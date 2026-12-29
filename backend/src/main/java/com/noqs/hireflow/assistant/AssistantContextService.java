package com.noqs.hireflow.assistant;

import com.noqs.hireflow.common.security.CurrentUser;
import java.sql.Array;
import java.sql.SQLException;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Assembles strictly role- and user-scoped context from PostgreSQL for the AI assistant.
 * Every query is parameterized by the authenticated JWT identity so a user's prompt can
 * never cause another role's or another user's records to be loaded into the LLM context.
 */
@Service
public class AssistantContextService {

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    private static final DateTimeFormatter IST_FORMAT =
            DateTimeFormatter.ofPattern("dd MMM yyyy, hh:mm a 'IST'", Locale.ENGLISH).withZone(IST);

    private final JdbcClient jdbc;

    public AssistantContextService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> buildScopedContext(CurrentUser caller) {
        return switch (caller.role()) {
            case ADMIN -> buildAdminContext(caller.id());
            case INTERVIEWER -> buildInterviewerContext(caller.id());
            case CANDIDATE -> buildCandidateContext(caller.id());
        };
    }

    private Map<String, Object> buildAdminContext(UUID adminUserId) {
        Map<String, Object> ctx = new LinkedHashMap<>();
        ctx.put("role", "ADMIN_HR");
        ctx.put("timezone", "IST (Asia/Kolkata)");
        ctx.put("currentTimeIst", formatIst(Instant.now()));
        ctx.put("user", loadUserBasics(adminUserId));

        Map<String, Object> overview = jdbc.sql("""
                SELECT COUNT(*) AS total_applications,
                       COUNT(*) FILTER (WHERE status IN ('SHORTLISTED','INTERVIEW_SCHEDULED','INTERVIEW_COMPLETED','SELECTED')) AS shortlisted,
                       COUNT(*) FILTER (WHERE status = 'REJECTED') AS rejected,
                       COUNT(*) FILTER (WHERE status = 'SELECTED') AS selected
                FROM applications
                """)
                .query((rs, n) -> {
                    long total = rs.getLong("total_applications");
                    long selected = rs.getLong("selected");
                    double conv = total == 0 ? 0.0 : Math.round(((double) selected / total) * 10000.0) / 100.0;
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("totalApplications", total);
                    m.put("shortlisted", rs.getLong("shortlisted"));
                    m.put("rejected", rs.getLong("rejected"));
                    m.put("selected", selected);
                    m.put("conversionRatePercent", conv);
                    return m;
                }).single();

        Map<String, Object> interviewCounts = jdbc.sql("""
                SELECT COUNT(*) FILTER (WHERE status = 'SCHEDULED') AS pending,
                       COUNT(*) FILTER (WHERE status = 'COMPLETED') AS completed,
                       COUNT(*) FILTER (WHERE status = 'CANCELLED') AS cancelled
                FROM interviews
                """)
                .query((rs, n) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("pending", rs.getLong("pending"));
                    m.put("completed", rs.getLong("completed"));
                    m.put("cancelled", rs.getLong("cancelled"));
                    return m;
                }).single();
        overview.put("interviews", interviewCounts);
        ctx.put("overview", overview);

        List<Map<String, Object>> jobs = jdbc.sql("""
                SELECT title, department, type, openings, deadline, status, required_skills
                FROM jobs
                WHERE status <> 'ARCHIVED'
                ORDER BY created_at DESC
                LIMIT 20
                """)
                .query((rs, n) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("title", rs.getString("title"));
                    m.put("department", rs.getString("department"));
                    m.put("type", rs.getString("type"));
                    m.put("openings", rs.getInt("openings"));
                    m.put("deadline", String.valueOf(rs.getDate("deadline")));
                    m.put("status", rs.getString("status"));
                    m.put("requiredSkills", textArray(rs.getArray("required_skills")));
                    return m;
                }).list();
        ctx.put("jobs", jobs);

        List<Map<String, Object>> applications = jdbc.sql("""
                SELECT cu.name AS candidate_name,
                       cu.email AS candidate_email,
                       j.title AS job_title,
                       a.status,
                       a.created_at,
                       (SELECT ra.match_score
                        FROM resumes r
                        JOIN resume_analyses ra ON ra.resume_id = r.id
                        WHERE r.application_id = a.id AND ra.state = 'DONE'
                        ORDER BY ra.created_at DESC LIMIT 1) AS match_score,
                       (SELECT ra.result->>'recommendation'
                        FROM resumes r
                        JOIN resume_analyses ra ON ra.resume_id = r.id
                        WHERE r.application_id = a.id AND ra.state = 'DONE'
                        ORDER BY ra.created_at DESC LIMIT 1) AS ai_recommendation,
                       (SELECT iu.name || ' (Round ' || asg.round_no || ')'
                        FROM assignments asg
                        JOIN interviewer_profiles ip ON ip.id = asg.interviewer_id
                        JOIN users iu ON iu.id = ip.user_id
                        WHERE asg.application_id = a.id
                        ORDER BY asg.round_no DESC, asg.created_at DESC LIMIT 1) AS latest_assignment
                FROM applications a
                JOIN jobs j ON j.id = a.job_id
                JOIN candidate_profiles cp ON cp.id = a.candidate_id
                JOIN users cu ON cu.id = cp.user_id
                ORDER BY a.created_at DESC
                LIMIT 25
                """)
                .query((rs, n) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("candidate", rs.getString("candidate_name"));
                    m.put("email", rs.getString("candidate_email"));
                    m.put("job", rs.getString("job_title"));
                    m.put("status", rs.getString("status"));
                    m.put("appliedAtIst", formatIst(rs.getTimestamp("created_at").toInstant()));
                    Object score = rs.getObject("match_score");
                    m.put("aiMatchScore", score);
                    m.put("aiRecommendation", rs.getString("ai_recommendation"));
                    m.put("latestAssignment", rs.getString("latest_assignment"));
                    return m;
                }).list();
        ctx.put("applications", applications);

        List<Map<String, Object>> interviews = jdbc.sql("""
                SELECT cu.name AS candidate_name,
                       iu.name AS interviewer_name,
                       j.title AS job_title,
                       i.round_no,
                       i.status,
                       s.start_at,
                       s.end_at,
                       (i.meeting_link IS NOT NULL AND i.meeting_link <> '') AS has_meeting_link
                FROM interviews i
                JOIN slots s ON s.id = i.slot_id
                JOIN applications a ON a.id = i.application_id
                JOIN jobs j ON j.id = a.job_id
                JOIN candidate_profiles cp ON cp.id = a.candidate_id
                JOIN users cu ON cu.id = cp.user_id
                JOIN interviewer_profiles ip ON ip.id = s.interviewer_id
                JOIN users iu ON iu.id = ip.user_id
                ORDER BY s.start_at DESC
                LIMIT 25
                """)
                .query((rs, n) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("candidate", rs.getString("candidate_name"));
                    m.put("interviewer", rs.getString("interviewer_name"));
                    m.put("job", rs.getString("job_title"));
                    m.put("roundNo", rs.getInt("round_no"));
                    m.put("status", rs.getString("status"));
                    m.put("startAtIst", formatIst(rs.getTimestamp("start_at").toInstant()));
                    m.put("endAtIst", formatIst(rs.getTimestamp("end_at").toInstant()));
                    m.put("hasMeetingLink", rs.getBoolean("has_meeting_link"));
                    return m;
                }).list();
        ctx.put("interviews", interviews);

        List<Map<String, Object>> workload = jdbc.sql("""
                SELECT u.name,
                       ip.designation,
                       u.status,
                       COUNT(i.id) FILTER (WHERE i.status = 'SCHEDULED') AS scheduled_count,
                       COUNT(i.id) FILTER (WHERE i.status = 'COMPLETED') AS completed_count
                FROM interviewer_profiles ip
                JOIN users u ON u.id = ip.user_id
                LEFT JOIN slots s ON s.interviewer_id = ip.id
                LEFT JOIN interviews i ON i.slot_id = s.id
                GROUP BY ip.id, u.name, ip.designation, u.status
                ORDER BY scheduled_count DESC, u.name ASC
                LIMIT 20
                """)
                .query((rs, n) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("name", rs.getString("name"));
                    m.put("designation", rs.getString("designation"));
                    m.put("status", rs.getString("status"));
                    m.put("scheduledInterviews", rs.getLong("scheduled_count"));
                    m.put("completedInterviews", rs.getLong("completed_count"));
                    return m;
                }).list();
        ctx.put("interviewerWorkload", workload);

        List<Map<String, Object>> feedback = jdbc.sql("""
                SELECT cu.name AS candidate_name,
                       j.title AS job_title,
                       i.round_no,
                       au.name AS author_name,
                       f.overall,
                       f.recommendation,
                       f.strengths,
                       f.weaknesses
                FROM feedback f
                JOIN interviews i ON i.id = f.interview_id
                JOIN applications a ON a.id = i.application_id
                JOIN jobs j ON j.id = a.job_id
                JOIN candidate_profiles cp ON cp.id = a.candidate_id
                JOIN users cu ON cu.id = cp.user_id
                JOIN users au ON au.id = f.author_id
                ORDER BY f.created_at DESC
                LIMIT 20
                """)
                .query((rs, n) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("candidate", rs.getString("candidate_name"));
                    m.put("job", rs.getString("job_title"));
                    m.put("roundNo", rs.getInt("round_no"));
                    m.put("interviewer", rs.getString("author_name"));
                    m.put("overallOutOf5", rs.getInt("overall"));
                    m.put("recommendation", rs.getString("recommendation"));
                    m.put("strengths", truncate(rs.getString("strengths"), 160));
                    m.put("weaknesses", truncate(rs.getString("weaknesses"), 160));
                    return m;
                }).list();
        ctx.put("recentFeedback", feedback);
        return ctx;
    }

    private Map<String, Object> buildInterviewerContext(UUID interviewerUserId) {
        Map<String, Object> ctx = new LinkedHashMap<>();
        ctx.put("role", "INTERVIEWER");
        ctx.put("timezone", "IST (Asia/Kolkata)");
        ctx.put("currentTimeIst", formatIst(Instant.now()));
        ctx.put("note", "Strictly scoped to ONLY this interviewer's assigned candidates, own slots, own interviews, and own feedback.");

        Map<String, Object> profile = jdbc.sql("""
                SELECT u.name, u.email, ip.designation, ip.expertise
                FROM users u
                LEFT JOIN interviewer_profiles ip ON ip.user_id = u.id
                WHERE u.id = :userId
                """)
                .param("userId", interviewerUserId)
                .query((rs, n) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("name", rs.getString("name"));
                    m.put("email", rs.getString("email"));
                    m.put("designation", rs.getString("designation"));
                    m.put("expertise", textArray(rs.getArray("expertise")));
                    return m;
                }).optional().orElse(Map.of());
        ctx.put("profile", profile);

        List<Map<String, Object>> assignedCandidates = jdbc.sql("""
                SELECT DISTINCT cu.name AS candidate_name,
                       j.title AS job_title,
                       j.required_skills,
                       asg.round_no,
                       a.status AS application_status
                FROM assignments asg
                JOIN interviewer_profiles ip ON ip.id = asg.interviewer_id
                JOIN applications a ON a.id = asg.application_id
                JOIN jobs j ON j.id = a.job_id
                JOIN candidate_profiles cp ON cp.id = a.candidate_id
                JOIN users cu ON cu.id = cp.user_id
                WHERE ip.user_id = :userId
                ORDER BY asg.round_no ASC, cu.name ASC
                LIMIT 25
                """)
                .param("userId", interviewerUserId)
                .query((rs, n) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("candidate", rs.getString("candidate_name"));
                    m.put("job", rs.getString("job_title"));
                    m.put("requiredSkills", textArray(rs.getArray("required_skills")));
                    m.put("assignedRound", rs.getInt("round_no"));
                    m.put("applicationStatus", rs.getString("application_status"));
                    return m;
                }).list();
        ctx.put("myAssignedCandidates", assignedCandidates);

        List<Map<String, Object>> mySlots = jdbc.sql("""
                SELECT s.start_at, s.end_at, s.status
                FROM slots s
                JOIN interviewer_profiles ip ON ip.id = s.interviewer_id
                WHERE ip.user_id = :userId
                  AND s.status <> 'REMOVED'
                  AND s.end_at >= now()
                ORDER BY s.start_at ASC
                LIMIT 30
                """)
                .param("userId", interviewerUserId)
                .query((rs, n) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("startAtIst", formatIst(rs.getTimestamp("start_at").toInstant()));
                    m.put("endAtIst", formatIst(rs.getTimestamp("end_at").toInstant()));
                    m.put("status", rs.getString("status"));
                    return m;
                }).list();
        ctx.put("myUpcomingSlots", mySlots);

        List<Map<String, Object>> myInterviews = jdbc.sql("""
                SELECT cu.name AS candidate_name,
                       j.title AS job_title,
                       i.round_no,
                       i.status,
                       s.start_at,
                       s.end_at,
                       i.meeting_link,
                       EXISTS (SELECT 1 FROM feedback f WHERE f.interview_id = i.id AND f.author_id = :userId) AS feedback_submitted
                FROM interviews i
                JOIN slots s ON s.id = i.slot_id
                JOIN interviewer_profiles ip ON ip.id = s.interviewer_id
                JOIN applications a ON a.id = i.application_id
                JOIN jobs j ON j.id = a.job_id
                JOIN candidate_profiles cp ON cp.id = a.candidate_id
                JOIN users cu ON cu.id = cp.user_id
                WHERE ip.user_id = :userId
                ORDER BY s.start_at DESC
                LIMIT 25
                """)
                .param("userId", interviewerUserId)
                .query((rs, n) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("candidate", rs.getString("candidate_name"));
                    m.put("job", rs.getString("job_title"));
                    m.put("roundNo", rs.getInt("round_no"));
                    m.put("status", rs.getString("status"));
                    m.put("startAtIst", formatIst(rs.getTimestamp("start_at").toInstant()));
                    m.put("endAtIst", formatIst(rs.getTimestamp("end_at").toInstant()));
                    m.put("meetingLink", rs.getString("meeting_link"));
                    m.put("feedbackSubmitted", rs.getBoolean("feedback_submitted"));
                    return m;
                }).list();
        ctx.put("myInterviews", myInterviews);

        List<Map<String, Object>> myFeedback = jdbc.sql("""
                SELECT cu.name AS candidate_name,
                       j.title AS job_title,
                       i.round_no,
                       f.overall,
                       f.recommendation
                FROM feedback f
                JOIN interviews i ON i.id = f.interview_id
                JOIN applications a ON a.id = i.application_id
                JOIN jobs j ON j.id = a.job_id
                JOIN candidate_profiles cp ON cp.id = a.candidate_id
                JOIN users cu ON cu.id = cp.user_id
                WHERE f.author_id = :userId
                ORDER BY f.created_at DESC
                LIMIT 15
                """)
                .param("userId", interviewerUserId)
                .query((rs, n) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("candidate", rs.getString("candidate_name"));
                    m.put("job", rs.getString("job_title"));
                    m.put("roundNo", rs.getInt("round_no"));
                    m.put("overallOutOf5", rs.getInt("overall"));
                    m.put("recommendation", rs.getString("recommendation"));
                    return m;
                }).list();
        ctx.put("mySubmittedFeedback", myFeedback);
        return ctx;
    }

    private Map<String, Object> buildCandidateContext(UUID candidateUserId) {
        Map<String, Object> ctx = new LinkedHashMap<>();
        ctx.put("role", "CANDIDATE");
        ctx.put("timezone", "IST (Asia/Kolkata)");
        ctx.put("currentTimeIst", formatIst(Instant.now()));
        ctx.put("note", "Strictly scoped to ONLY this candidate's own profile, own applications (no AI scores), own interviews (no feedback), and public open jobs.");
        ctx.put("user", loadUserBasics(candidateUserId));

        ctx.put("policies", Map.of(
                "resumeUpload", "PDF or DOCX only, max 5 MB",
                "rescheduleRule", "Allowed up to 24 hours before interview start, max 2 reschedules",
                "cancelRule", "Allowed up to 24 hours before interview start",
                "slotBooking", "After HR shortlists your application and assigns an interviewer, book from My Applications"));

        List<Map<String, Object>> openJobs = jdbc.sql("""
                SELECT title, department, type, openings, deadline, required_skills
                FROM jobs
                WHERE status = 'OPEN'
                ORDER BY deadline ASC
                LIMIT 15
                """)
                .query((rs, n) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("title", rs.getString("title"));
                    m.put("department", rs.getString("department"));
                    m.put("type", rs.getString("type"));
                    m.put("openings", rs.getInt("openings"));
                    m.put("deadline", String.valueOf(rs.getDate("deadline")));
                    m.put("requiredSkills", textArray(rs.getArray("required_skills")));
                    return m;
                }).list();
        ctx.put("openJobs", openJobs);

        List<Map<String, Object>> myApps = jdbc.sql("""
                SELECT j.title AS job_title,
                       a.status,
                       a.created_at
                FROM applications a
                JOIN jobs j ON j.id = a.job_id
                JOIN candidate_profiles cp ON cp.id = a.candidate_id
                WHERE cp.user_id = :userId
                ORDER BY a.created_at DESC
                LIMIT 15
                """)
                .param("userId", candidateUserId)
                .query((rs, n) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("job", rs.getString("job_title"));
                    m.put("status", rs.getString("status"));
                    m.put("appliedAtIst", formatIst(rs.getTimestamp("created_at").toInstant()));
                    return m;
                }).list();
        ctx.put("myApplications", myApps);

        List<Map<String, Object>> myInterviews = jdbc.sql("""
                SELECT j.title AS job_title,
                       i.round_no,
                       i.status,
                       iu.name AS interviewer_name,
                       s.start_at,
                       s.end_at,
                       i.meeting_link,
                       i.reschedule_count
                FROM interviews i
                JOIN slots s ON s.id = i.slot_id
                JOIN interviewer_profiles ip ON ip.id = s.interviewer_id
                JOIN users iu ON iu.id = ip.user_id
                JOIN applications a ON a.id = i.application_id
                JOIN jobs j ON j.id = a.job_id
                JOIN candidate_profiles cp ON cp.id = a.candidate_id
                WHERE cp.user_id = :userId
                ORDER BY s.start_at DESC
                LIMIT 15
                """)
                .param("userId", candidateUserId)
                .query((rs, n) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("job", rs.getString("job_title"));
                    m.put("roundNo", rs.getInt("round_no"));
                    m.put("status", rs.getString("status"));
                    m.put("interviewerName", rs.getString("interviewer_name"));
                    m.put("startAtIst", formatIst(rs.getTimestamp("start_at").toInstant()));
                    m.put("endAtIst", formatIst(rs.getTimestamp("end_at").toInstant()));
                    m.put("meetingLink", rs.getString("meeting_link"));
                    m.put("reschedulesUsed", rs.getInt("reschedule_count"));
                    m.put("reschedulesRemaining", Math.max(0, 2 - rs.getInt("reschedule_count")));
                    return m;
                }).list();
        ctx.put("myInterviews", myInterviews);
        return ctx;
    }

    private Map<String, Object> loadUserBasics(UUID userId) {
        return jdbc.sql("SELECT name, email FROM users WHERE id = :userId")
                .param("userId", userId)
                .query((rs, n) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("name", rs.getString("name"));
                    m.put("email", rs.getString("email"));
                    return m;
                }).optional().orElse(Map.of());
    }

    private List<String> textArray(Array sqlArray) throws SQLException {
        if (sqlArray == null) {
            return List.of();
        }
        Object raw = sqlArray.getArray();
        if (raw instanceof String[] strings) {
            return Arrays.asList(strings);
        }
        if (raw instanceof Object[] objects) {
            return Arrays.stream(objects).map(String::valueOf).toList();
        }
        return List.of();
    }

    private String formatIst(Instant instant) {
        return instant == null ? "" : IST_FORMAT.format(instant);
    }

    private String truncate(String value, int maxChars) {
        if (value == null || value.isBlank()) {
            return "";
        }
        String trimmed = value.trim();
        return trimmed.length() <= maxChars ? trimmed : trimmed.substring(0, maxChars) + "...";
    }
}

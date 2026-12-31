import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { listInterviews } from '../../api/interviews';
import { useAuth } from '../../auth/AuthContext';
import AppShell from '../../components/AppShell';
import ScheduleCalendar, { type CalendarEventItem } from '../../components/ScheduleCalendar';
import StateBox from '../../components/StateBox';
import { formatErrorMessage, isWithin24Hours } from '../../components/format';

export default function CandidateCalendar() {
  const { token } = useAuth();

  const interviewsQuery = useQuery({
    queryKey: ['candidate-calendar-interviews'],
    queryFn: () => listInterviews(token!, { size: 100 }),
    enabled: Boolean(token),
  });

  const events: CalendarEventItem[] = useMemo(() => {
    const items = interviewsQuery.data?.items ?? [];
    return items.map((iv) => {
      const locked = isWithin24Hours(iv.startAt);
      const isScheduled = iv.status === 'SCHEDULED';
      return {
        id: iv.id,
        startAt: iv.startAt,
        endAt: iv.endAt,
        kind: iv.status,
        pillTitle: `${iv.jobTitle} R${iv.roundNo}`,
        title: `${iv.jobTitle} · Round ${iv.roundNo}`,
        subtitle: `Interviewer: ${iv.interviewer.name} · ${iv.durationMinutes} min`,
        meta: iv.meetingLink
          ? `Meeting link ready`
          : isScheduled
            ? 'Meeting link will be added before the interview'
            : undefined,
        action: (
          <div className="row">
            {iv.meetingLink && isScheduled && (
              <a
                href={iv.meetingLink}
                target="_blank"
                rel="noreferrer"
                className="btn btn--primary btn--sm"
              >
                Join Meeting
              </a>
            )}
            {isScheduled && !locked && (
              <Link
                to={`/candidate/book/${iv.applicationId}?reschedule=${iv.id}`}
                className="btn btn--secondary btn--sm"
              >
                Reschedule
              </Link>
            )}
            {isScheduled && locked && (
              <span className="muted-note">Locked (&lt;24h)</span>
            )}
            {!isScheduled && (
              <Link to="/candidate/interviews" className="btn btn--secondary btn--sm">
                View Details
              </Link>
            )}
          </div>
        ),
      };
    });
  }, [interviewsQuery.data]);

  return (
    <AppShell showSidebar>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Interview Calendar</h1>
          <p className="page-subtitle">
            Track your upcoming and past interview rounds at a glance. Only your own interviews appear here.
          </p>
        </div>
        <Link to="/candidate/interviews" className="btn btn--secondary btn--sm">
          List View
        </Link>
      </div>

      {interviewsQuery.isLoading && <StateBox kind="loading" title="Loading your calendar..." />}
      {interviewsQuery.isError && (
        <StateBox
          kind="error"
          title="Could not load calendar"
          description={formatErrorMessage(interviewsQuery.error)}
          actionLabel="Retry"
          onAction={() => interviewsQuery.refetch()}
        />
      )}

      {!interviewsQuery.isLoading && !interviewsQuery.isError && (
        <ScheduleCalendar
          events={events}
          emptyMessage="No interviews on this day. Book open slots from My Applications once shortlisted."
        />
      )}
    </AppShell>
  );
}

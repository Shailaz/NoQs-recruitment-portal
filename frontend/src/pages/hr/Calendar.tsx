import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { listInterviewers, listInterviews } from '../../api/interviews';
import { useAuth } from '../../auth/AuthContext';
import AppShell from '../../components/AppShell';
import ScheduleCalendar, { type CalendarEventItem } from '../../components/ScheduleCalendar';
import StateBox from '../../components/StateBox';
import { formatErrorMessage } from '../../components/format';
import type { InterviewStatus } from '../../types/api';

export default function HrCalendar() {
  const { token } = useAuth();
  const [statusFilter, setStatusFilter] = useState<InterviewStatus | ''>('');
  const [interviewerFilter, setInterviewerFilter] = useState('');

  const interviewsQuery = useQuery({
    queryKey: ['hr-calendar-interviews', statusFilter],
    queryFn: () => listInterviews(token!, { status: statusFilter, size: 100 }),
    enabled: Boolean(token),
  });

  const interviewersQuery = useQuery({
    queryKey: ['hr-interviewers'],
    queryFn: () => listInterviewers(token!, 0, 100),
    enabled: Boolean(token),
  });

  const events: CalendarEventItem[] = useMemo(() => {
    const items = interviewsQuery.data?.items ?? [];
    return items
      .filter((iv) => !interviewerFilter || iv.interviewer.id === interviewerFilter)
      .map((iv) => ({
        id: iv.id,
        startAt: iv.startAt,
        endAt: iv.endAt,
        kind: iv.status,
        pillTitle: `${iv.candidate.name}`,
        title: `${iv.candidate.name} · ${iv.jobTitle} (Round ${iv.roundNo})`,
        subtitle: `Interviewer: ${iv.interviewer.name} · ${iv.durationMinutes} min`,
        meta: iv.meetingLink ? `Meeting link: ${iv.meetingLink}` : 'No meeting link added yet',
        action: (
          <div className="row">
            <Link to={`/hr/applications/${iv.applicationId}`} className="btn btn--secondary btn--sm">
              View Candidate
            </Link>
            <Link to="/hr/interviews" className="btn btn--primary btn--sm">
              Manage
            </Link>
          </div>
        ),
      }));
  }, [interviewsQuery.data, interviewerFilter]);

  return (
    <AppShell showSidebar>
      <div className="page-header">
        <div>
          <h1 className="page-title">HR Interview Calendar</h1>
          <p className="page-subtitle">
            View all scheduled, completed, and cancelled interviews across the organization.
          </p>
        </div>
        <Link to="/hr/interviews" className="btn btn--secondary btn--sm">
          List View
        </Link>
      </div>

      {interviewsQuery.isLoading && <StateBox kind="loading" title="Loading interview calendar..." />}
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
          emptyMessage="No interviews scheduled on this day for the selected filters."
          toolbar={
            <>
              <select
                className="select"
                style={{ width: '170px' }}
                value={interviewerFilter}
                onChange={(e) => setInterviewerFilter(e.target.value)}
                aria-label="Filter by interviewer"
              >
                <option value="">All Interviewers</option>
                {(interviewersQuery.data?.items ?? []).map((int) => (
                  <option key={int.id} value={int.id}>
                    {int.name}
                  </option>
                ))}
              </select>
              <select
                className="select"
                style={{ width: '150px' }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as InterviewStatus | '')}
                aria-label="Filter by status"
              >
                <option value="">All Statuses</option>
                <option value="SCHEDULED">Scheduled</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </>
          }
        />
      )}
    </AppShell>
  );
}

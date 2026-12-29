import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { listInterviews, listSlots } from '../../api/interviews';
import { useAuth } from '../../auth/AuthContext';
import AppShell from '../../components/AppShell';
import ScheduleCalendar, { type CalendarEventItem } from '../../components/ScheduleCalendar';
import StateBox from '../../components/StateBox';
import { formatErrorMessage } from '../../components/format';

export default function InterviewerCalendar() {
  const { token } = useAuth();
  const [showOpenSlots, setShowOpenSlots] = useState(true);

  const interviewsQuery = useQuery({
    queryKey: ['interviewer-calendar'],
    queryFn: () => listInterviews(token!, { size: 100 }),
    enabled: Boolean(token),
  });

  const slotsQuery = useQuery({
    queryKey: ['interviewer-calendar-slots'],
    queryFn: () => listSlots(token!),
    enabled: Boolean(token && showOpenSlots),
  });

  const events: CalendarEventItem[] = useMemo(() => {
    const interviewEvents: CalendarEventItem[] = (interviewsQuery.data?.items ?? []).map((iv) => ({
      id: `iv-${iv.id}`,
      startAt: iv.startAt,
      endAt: iv.endAt,
      kind: iv.status,
      pillTitle: iv.candidate.name,
      title: `${iv.candidate.name} · ${iv.jobTitle} (Round ${iv.roundNo})`,
      subtitle: `Duration: ${iv.durationMinutes} min`,
      meta: iv.meetingLink ? `Meeting link: ${iv.meetingLink}` : 'No meeting link added yet',
      action: (
        <Link to={`/interviewer/interviews/${iv.id}`} className="btn btn--primary btn--sm">
          Open Workspace
        </Link>
      ),
    }));

    const openSlotEvents: CalendarEventItem[] = showOpenSlots
      ? (slotsQuery.data ?? [])
          .filter((slot) => slot.status === 'OPEN')
          .map((slot) => ({
            id: `slot-${slot.id}`,
            startAt: slot.startAt,
            endAt: slot.endAt,
            kind: 'OPEN_SLOT',
            pillTitle: 'Open Slot',
            title: 'Open Availability Slot',
            subtitle: 'Available for assigned candidates to book',
            action: (
              <Link to="/interviewer/availability" className="btn btn--secondary btn--sm">
                Manage Slots
              </Link>
            ),
          }))
      : [];

    return [...interviewEvents, ...openSlotEvents];
  }, [interviewsQuery.data, slotsQuery.data, showOpenSlots]);

  return (
    <AppShell showSidebar>
      <div className="page-header">
        <div>
          <h1 className="page-title">Interview Calendar</h1>
          <p className="page-subtitle">
            View your booked interviews and open availability slots. Click any interview to open its workspace.
          </p>
        </div>
        <Link to="/interviewer/availability" className="btn btn--secondary btn--sm">
          + Add Availability
        </Link>
      </div>

      {interviewsQuery.isLoading && <StateBox kind="loading" title="Loading calendar..." />}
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
          emptyMessage="No interviews or open slots on this day."
          toolbar={
            <label className="checkbox-row" style={{ cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={showOpenSlots}
                onChange={(e) => setShowOpenSlots(e.target.checked)}
              />
              <span>Show open slots</span>
            </label>
          }
        />
      )}
    </AppShell>
  );
}

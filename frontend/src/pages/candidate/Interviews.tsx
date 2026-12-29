import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cancelInterview, listInterviews } from '../../api/interviews';
import { useAuth } from '../../auth/AuthContext';
import AppShell from '../../components/AppShell';
import GlassModal from '../../components/GlassModal';
import StateBox from '../../components/StateBox';
import StatusBadge from '../../components/StatusBadge';
import { formatDateTime, formatErrorMessage, isWithin24Hours } from '../../components/format';

export default function CandidateInterviews() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const [cancelTarget, setCancelTarget] = useState<{ id: string; label: string } | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['interviews', 'candidate'],
    queryFn: () => listInterviews(token!),
    enabled: Boolean(token),
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => cancelInterview(id, reason, token!),
    onSuccess: () => {
      setCancellingId(null);
      setCancelReason('');
      queryClient.invalidateQueries({ queryKey: ['interviews'] });
      queryClient.invalidateQueries({ queryKey: ['my-applications'] });
    },
  });

  const interviews = data?.items ?? [];

  return (
    <AppShell showSidebar>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Interviews</h1>
          <p className="page-subtitle">View scheduled rounds, meeting links, or reschedule open bookings.</p>
        </div>
      </div>

      {cancelMutation.isError && (
        <div className="alert alert--error" role="alert">
          {formatErrorMessage(cancelMutation.error)}
        </div>
      )}

      {isLoading && <StateBox kind="loading" title="Loading your interviews..." />}

      {isError && (
        <StateBox
          kind="error"
          title="Could not load interviews"
          description={formatErrorMessage(error)}
          actionLabel="Retry"
          onAction={() => refetch()}
        />
      )}

      {!isLoading && !isError && interviews.length === 0 && (
        <StateBox
          kind="empty"
          title="No interviews scheduled"
          description="Once HR shortlists your application and assigns an interviewer, you can book a slot from My Applications."
        />
      )}

      {!isLoading && !isError && interviews.length > 0 && (
        <div className="stack">
          {interviews.map((iv) => {
            const locked = isWithin24Hours(iv.startAt);
            const isScheduled = iv.status === 'SCHEDULED';
            const isCancelling = cancellingId === iv.id;
            return (
              <div key={iv.id} className="card stack">
                <div className="row-between">
                  <div>
                    <h3>
                      {iv.jobTitle} &middot; Round {iv.roundNo}
                    </h3>
                    <p className="page-subtitle">
                      {formatDateTime(iv.startAt)} ({iv.durationMinutes} min) &middot; Interviewer:{' '}
                      {iv.interviewer.name}
                    </p>
                  </div>
                  <StatusBadge value={iv.status} />
                </div>

                <div>
                  <strong>Meeting Link: </strong>
                  {iv.meetingLink ? (
                    <a href={iv.meetingLink} target="_blank" rel="noreferrer">
                      {iv.meetingLink}
                    </a>
                  ) : (
                    <span className="muted-note">Will be added before the interview</span>
                  )}
                </div>

                {isScheduled && (
                  <div className="stack">
                    <div className="row-between">
                      <div className="row">
                        {locked ? (
                          <>
                            <button type="button" className="btn btn--secondary btn--sm" disabled>
                              Reschedule
                            </button>
                            <button type="button" className="btn btn--secondary btn--sm" disabled>
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <Link
                              to={`/candidate/book/${iv.applicationId}?reschedule=${iv.id}`}
                              className="btn btn--secondary btn--sm"
                            >
                              Reschedule
                            </Link>
                            <button
                              type="button"
                              className="btn btn--danger btn--sm"
                              disabled={cancelMutation.isPending}
                              onClick={() => {
                                setCancellingId(iv.id);
                                setCancelReason('');
                              }}
                            >
                              Cancel
                            </button>
                          </>
                        )}
                      </div>
                      {locked && (
                        <span className="muted-note">
                          Reschedule and cancel are locked within 24 hours of start time.
                        </span>
                      )}
                    </div>

                    {isCancelling && (
                      <div className="card stack" style={{ background: 'var(--surface-muted)' }}>
                        <strong>Cancel this interview?</strong>
                        <div className="field">
                          <label htmlFor={`cancel-reason-${iv.id}`}>Reason (optional)</label>
                          <input
                            id={`cancel-reason-${iv.id}`}
                            className="input"
                            maxLength={500}
                            value={cancelReason}
                            onChange={(e) => setCancelReason(e.target.value)}
                            placeholder="Share a brief reason..."
                          />
                        </div>
                        <div className="row">
                          <button
                            type="button"
                            className="btn btn--danger btn--sm"
                            disabled={cancelMutation.isPending}
                            onClick={() => cancelMutation.mutate({ id: iv.id, reason: cancelReason.trim() })}
                          >
                            {cancelMutation.isPending ? 'Cancelling...' : 'Confirm Cancel'}
                          </button>
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            disabled={cancelMutation.isPending}
                            onClick={() => {
                              setCancellingId(null);
                              setCancelReason('');
                            }}
                          >
                            Keep Interview
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <GlassModal
        open={Boolean(cancelTarget)}
        title="Cancel Interview?"
        description={
          cancelTarget
            ? `Cancel ${cancelTarget.label}? The time slot will be released back to the interviewer.`
            : ''
        }
        tone="danger"
        inputLabel="Reason for cancelling (optional)"
        inputPlaceholder="e.g., Schedule conflict, feeling unwell..."
        inputType="textarea"
        confirmLabel="Confirm Cancellation"
        cancelLabel="Keep Interview"
        busy={cancelMutation.isPending}
        onCancel={() => setCancelTarget(null)}
        onConfirm={(reason) => {
          if (!cancelTarget) return;
          cancelMutation.mutate(
            { id: cancelTarget.id, reason },
            { onSettled: () => setCancelTarget(null) },
          );
        }}
      />
    </AppShell>
  );
}

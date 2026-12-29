import { useMemo, useState, type ReactNode } from 'react';
import { formatDate, formatTime } from './format';

export type CalendarEventKind = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'OPEN_SLOT';

export interface CalendarEventItem {
  id: string;
  startAt: string;
  endAt: string;
  kind: CalendarEventKind;
  pillTitle: string;
  title: string;
  subtitle: string;
  meta?: string;
  action?: ReactNode;
}

interface ScheduleCalendarProps {
  events: CalendarEventItem[];
  emptyMessage?: string;
  toolbar?: ReactNode;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function localDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function ScheduleCalendar({
  events,
  emptyMessage = 'No events scheduled on this day.',
  toolbar,
}: ScheduleCalendarProps) {
  const todayKey = localDayKey(new Date());
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDay, setSelectedDay] = useState(todayKey);

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    const sorted = [...events].sort(
      (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
    );
    for (const ev of sorted) {
      const key = localDayKey(new Date(ev.startAt));
      const list = map.get(key) ?? [];
      list.push(ev);
      map.set(key, list);
    }
    return map;
  }, [events]);

  const monthCells = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const firstDay = new Date(year, month, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ key: string; date: Date; inMonth: boolean }> = [];

    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = new Date(year, month, -i);
      cells.push({ key: localDayKey(d), date: d, inMonth: false });
    }
    for (let dNum = 1; dNum <= daysInMonth; dNum++) {
      const d = new Date(year, month, dNum);
      cells.push({ key: localDayKey(d), date: d, inMonth: true });
    }
    const trailing = (7 - (cells.length % 7)) % 7;
    for (let i = 1; i <= trailing; i++) {
      const d = new Date(year, month + 1, i);
      cells.push({ key: localDayKey(d), date: d, inMonth: false });
    }
    return cells;
  }, [cursor]);

  const monthLabel = cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const selectedEvents = byDay.get(selectedDay) ?? [];
  const selectedDateLabel = useMemo(() => {
    const [y, m, d] = selectedDay.split('-').map(Number);
    return formatDate(new Date(y, m - 1, d).toISOString());
  }, [selectedDay]);

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const shiftMonth = (delta: number) => {
    setCursor((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  const jumpToday = () => {
    const now = new Date();
    setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDay(localDayKey(now));
  };

  const upcomingCount = useMemo(
    () => events.filter((e) => e.kind === 'SCHEDULED' && new Date(e.endAt) >= new Date()).length,
    [events],
  );
  const openSlotCount = useMemo(
    () => events.filter((e) => e.kind === 'OPEN_SLOT').length,
    [events],
  );

  return (
    <div className="stack">
      <div className="card stack">
        <div className="row-between">
          <div className="row">
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => shiftMonth(-1)}>
              ← Prev
            </button>
            <h2 style={{ minWidth: '170px', textAlign: 'center' }}>{monthLabel}</h2>
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => shiftMonth(1)}>
              Next →
            </button>
            <button type="button" className="btn btn--secondary btn--sm" onClick={jumpToday}>
              Today
            </button>
          </div>

          <div className="row">
            {toolbar}
            <span className="muted-note">TZ: {timezone}</span>
          </div>
        </div>

        <div className="calendar-legend">
          <span className="cal-legend-item">
            <span className="cal-dot cal-dot--scheduled" /> Scheduled ({upcomingCount})
          </span>
          <span className="cal-legend-item">
            <span className="cal-dot cal-dot--completed" /> Completed
          </span>
          <span className="cal-legend-item">
            <span className="cal-dot cal-dot--cancelled" /> Cancelled
          </span>
          {openSlotCount > 0 && (
            <span className="cal-legend-item">
              <span className="cal-dot cal-dot--open" /> Open Slots ({openSlotCount})
            </span>
          )}
        </div>

        <div className="calendar-grid-wrap">
          <div className="calendar-grid calendar-grid--head">
            {WEEKDAYS.map((day) => (
              <div key={day} className="calendar-weekday">
                {day}
              </div>
            ))}
          </div>

          <div className="calendar-grid">
            {monthCells.map((cell) => {
              const items = byDay.get(cell.key) ?? [];
              const isToday = cell.key === todayKey;
              const isSelected = cell.key === selectedDay;
              return (
                <button
                  key={cell.key}
                  type="button"
                  className={[
                    'calendar-cell',
                    cell.inMonth ? '' : 'is-outside',
                    isToday ? 'is-today' : '',
                    isSelected ? 'is-selected' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => setSelectedDay(cell.key)}
                >
                  <span className="calendar-cell__num">{cell.date.getDate()}</span>
                  <div className="calendar-cell__events">
                    {items.slice(0, 3).map((ev) => (
                      <span
                        key={ev.id}
                        className={`cal-pill cal-pill--${ev.kind.toLowerCase()}`}
                        title={`${formatTime(ev.startAt)} ${ev.title}`}
                      >
                        {formatTime(ev.startAt)} {ev.pillTitle}
                      </span>
                    ))}
                    {items.length > 3 && (
                      <span className="cal-more">+{items.length - 3} more</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="card stack">
        <div className="row-between">
          <h3>Schedule for {selectedDateLabel}</h3>
          <span className="muted-note">
            {selectedEvents.length} {selectedEvents.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        {selectedEvents.length === 0 ? (
          <p className="muted-note">{emptyMessage}</p>
        ) : (
          <div className="stack">
            {selectedEvents.map((ev) => (
              <div key={ev.id} className="cal-detail-card">
                <div className="cal-detail-card__main">
                  <div className="row">
                    <span className={`cal-pill cal-pill--${ev.kind.toLowerCase()}`}>
                      {ev.kind === 'OPEN_SLOT' ? 'OPEN SLOT' : ev.kind}
                    </span>
                    <strong>
                      {formatTime(ev.startAt)} – {formatTime(ev.endAt)}
                    </strong>
                  </div>
                  <div className="cal-detail-card__title">{ev.title}</div>
                  <div className="muted-note">{ev.subtitle}</div>
                  {ev.meta && <div className="muted-note">{ev.meta}</div>}
                </div>
                {ev.action && <div className="cal-detail-card__action">{ev.action}</div>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

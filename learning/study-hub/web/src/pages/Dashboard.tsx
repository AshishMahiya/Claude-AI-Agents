import { Link } from "react-router-dom";
import { api } from "../api";
import { Card, ErrorMessage, Loading, ProgressRing } from "../components";
import { useAsync } from "../hooks";

export function Dashboard() {
  const { data, error, reload } = useAsync(() => api.dashboard(), []);

  if (error) return <ErrorMessage message={error} onRetry={reload} />;
  if (!data) return <Loading />;

  const notStarted = data.currentWeek === 0;

  return (
    <>
      <h1>Dashboard</h1>

      <div className="grid">
        <Card>
          <div className="center">
            <ProgressRing percent={data.percentComplete} label="complete" />
            <p className="muted">
              {data.doneLessons} of {data.totalLessons} lessons done
              {data.inProgressLessons > 0 && `, ${data.inProgressLessons} in progress`}
            </p>
          </div>
        </Card>

        <Card title="Your plan">
          {notStarted ? (
            <p>
              Your plan starts on <strong>{data.startDate}</strong>.
            </p>
          ) : (
            <p className="big">
              Week {data.currentWeek} <span className="muted">of {data.totalWeeks}</span>
            </p>
          )}
          {data.currentPhaseTitle && (
            <p>
              Phase {data.currentPhaseNumber}: {data.currentPhaseTitle}
            </p>
          )}
          <p className="muted">
            Target: {data.hoursPerWeek} hours a week · Streak: {data.streakDays} {data.streakDays === 1 ? "day" : "days"}
          </p>
        </Card>
      </div>

      <Card title="Next up">
        {data.nextUp ? (
          <>
            <p>
              <Link to={`/lessons/${data.nextUp.slug}`}>{data.nextUp.title}</Link>
            </p>
            <p className="muted">
              Phase {data.nextUp.phaseNumber}: {data.nextUp.phaseTitle}
            </p>
          </>
        ) : (
          <p>Every lesson is done. Well done.</p>
        )}
      </Card>
    </>
  );
}

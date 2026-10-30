import { Link } from "react-router-dom";
import { api } from "../api";
import { ErrorMessage, KindBadge, Loading, ProgressBar, StatusDot } from "../components";
import { useAsync } from "../hooks";

export function Roadmap() {
  const { data: phases, error, reload } = useAsync(() => api.phases(), []);

  if (error) return <ErrorMessage message={error} onRetry={reload} />;
  if (!phases) return <Loading />;

  // Open the first phase that still has work left, so the page lands where you are.
  const firstOpen = phases.find((p) => p.percentComplete < 100)?.number;

  return (
    <>
      <h1>Roadmap</h1>
      <p className="muted">
        {phases.length} phases · {phases.reduce((sum, p) => sum + p.lessonCount, 0)} lessons
      </p>

      {phases.map((phase) => (
        <details key={phase.number} className="card phase" open={phase.number === firstOpen}>
          <summary>
            <span className="phase-title">
              <span className="phase-number">{phase.number}</span>
              {phase.title}
            </span>
            <span className="muted">
              Weeks {phase.weekStart}-{phase.weekEnd} · {phase.doneCount}/{phase.lessonCount}
            </span>
          </summary>

          <p className="goal">{phase.goal}</p>
          <ProgressBar percent={phase.percentComplete} />

          <ul className="lessons">
            {phase.lessons.map((lesson) => (
              <li key={lesson.slug}>
                <StatusDot status={lesson.status} />
                <Link to={`/lessons/${lesson.slug}`}>{lesson.title}</Link>
                <KindBadge kind={lesson.kind} />
              </li>
            ))}
          </ul>
        </details>
      ))}
    </>
  );
}

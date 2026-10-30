import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import { TutorDrawer } from "./TutorDrawer";
import { Dashboard } from "./pages/Dashboard";
import { Lesson } from "./pages/Lesson";
import { Roadmap } from "./pages/Roadmap";
import { Settings } from "./pages/Settings";

export function App() {
  return (
    <div className="shell">
      <header className="topbar">
        <span className="brand">GenAI Study Hub</span>
        <nav aria-label="Main">
          <NavLink to="/" end>
            Dashboard
          </NavLink>
          <NavLink to="/roadmap">Roadmap</NavLink>
          <NavLink to="/settings">Settings</NavLink>
        </nav>
      </header>

      <main className="content">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/roadmap" element={<Roadmap />} />
          <Route path="/lessons/:slug" element={<Lesson />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {/* Outside the routes, so the conversation survives navigating between pages. */}
      <TutorDrawer />
    </div>
  );
}

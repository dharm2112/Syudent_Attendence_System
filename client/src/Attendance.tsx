import React, { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";

interface LocationState {
  subject: string;
  division: string;
  faculty_email: string;
  attender_name: string;
  total_students: number;
}

export default function AttendancePage() {
  const location = useLocation();
  const navigate = useNavigate();

  // safely extract state
  const {
    subject = "",
    division = "",
    faculty_email = "",
    attender_name = "",
    total_students = 0,
  } = (location.state as LocationState) || {};

  const [presentRolls, setPresentRolls] = useState<number[]>([]);
  const [time, setTime] = useState<Date>(new Date());

  // clock updater
  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const toggleRoll = (roll: number) => {
    setPresentRolls((prev) =>
      prev.includes(roll) ? prev.filter((r) => r !== roll) : [...prev, roll]
    );
  };

  const setAll = (isCheck: boolean) => {
    if (isCheck) {
      setPresentRolls(Array.from({ length: total_students }, (_, i) => i + 1));
    } else {
      setPresentRolls([]);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // TODO: Send to backend
    alert(`Attendance submitted! Present: ${presentRolls.length}`);
  };

  return (
    <div className="attendance-container">
      <div className="attendance-header">
        <div className="header-left">
          <h2>Mark Attendance</h2>
          <div className="subline">
            Select present students for <b>{subject}</b> - <b>{division}</b>
          </div>
        </div>
        <div className="header-details">
          <span>📅 {time.toLocaleDateString()}</span>
          <span>⏰ {time.toLocaleTimeString()}</span>
          <span>📚 {subject}</span>
          <span>✉️ {attender_name}</span>
          <button
            type="button"
            className="secondary-btn back-btn"
            onClick={() => navigate(-1)}
          >
            ← Back to Setup
          </button>
        </div>
      </div>

      <div className="status-bar">
        <span className="status present">
          🟩 Present: {presentRolls.length}
        </span>
        <span className="status absent">
          🟥 Absent: {total_students - presentRolls.length}
        </span>
        <button type="button" className="mini-btn" onClick={() => setAll(true)}>
          Select All
        </button>
        <button type="button" className="mini-btn" onClick={() => setAll(false)}>
          Clear All
        </button>
      </div>

      <form onSubmit={handleSubmit} id="attendanceForm">
        <div className="roll-grid">
          {Array.from({ length: total_students }, (_, i) => i + 1).map((roll) => (
            <label className="roll-box" key={roll}>
              <input
                type="checkbox"
                checked={presentRolls.includes(roll)}
                onChange={() => toggleRoll(roll)}
              />
              Roll No. {roll}
            </label>
          ))}
        </div>

        <div className="submission-summary">
          <strong>Submission Summary:</strong>
          <ul>
            <li>
              Attendance report will be sent to: <span>{faculty_email}</span>
            </li>
            <li>Present students will receive confirmation emails</li>
            <li>
              Total present: {presentRolls.length} out of {total_students} students
            </li>
          </ul>
        </div>

        <button type="submit" className="primary-btn submit-btn">
          <span className="emoji">✈️</span> Submit Attendance &amp; Send Emails
        </button>
      </form>
    </div>
  );
}

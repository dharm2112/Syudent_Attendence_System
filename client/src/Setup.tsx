import React, { useState, ChangeEvent, FormEvent } from "react";
import { useNavigate } from "react-router-dom";

interface FormData {
  attender_name: string;
  attender_email: string;
  division: string;
  subject: string;
  faculty_email: string;
  total_students: number;
}

export default function SetupPage() {
  const navigate = useNavigate();

  const [formData, setFormData] = useState<FormData>({
    attender_name: "",
    attender_email: "",
    division: "",
    subject: "",
    faculty_email: "",
    total_students: 71,
  });

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    // navigate to attendance page with state
    navigate("/attendance", { state: formData });
  };

  return (
    <div className="center-card">
      <div className="icon-circle">
        <span className="icon">🎓</span>
      </div>
      <h1>Attendance Management</h1>
      <p className="subtitle">Setup class details to begin taking attendance</p>

      <form className="setup-form" onSubmit={handleSubmit}>
        <div className="form-row">
          <div className="form-group">
            <label>
              <span className="emoji">👤</span> Student Name (Taking Attendance)
            </label>
            <input
              type="text"
              name="attender_name"
              value={formData.attender_name}
              onChange={handleChange}
              placeholder="Enter your name"
              required
            />
          </div>
          <div className="form-group">
            <label>
              <span className="emoji">✉️</span> Your Email
            </label>
            <input
              type="email"
              name="attender_email"
              value={formData.attender_email}
              onChange={handleChange}
              placeholder="your.email@example.com"
              required
            />
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label>Class Division</label>
            <select
              name="division"
              value={formData.division}
              onChange={handleChange}
              required
            >
              <option value="">Select division</option>
              <option value="Division 1">Division 1</option>
              <option value="Division 2">Division 2</option>
            </select>
          </div>
          <div className="form-group">
            <label>
              <span className="emoji">📖</span> Subject
            </label>
            <input
              type="text"
              name="subject"
              value={formData.subject}
              onChange={handleChange}
              placeholder="Enter subject name"
              required
            />
          </div>
        </div>

        <div className="form-group">
          <label>
            <span className="emoji">✉️</span> Faculty Email
          </label>
          <input
            type="email"
            name="faculty_email"
            value={formData.faculty_email}
            onChange={handleChange}
            placeholder="faculty.email@example.com"
            required
          />
        </div>

        <div className="form-group readonly">
          <label>
            <span className="emoji">👥</span> Total Students:
          </label>
          <input type="text" readOnly value={formData.total_students} />
        </div>

        <button type="submit" className="primary-btn">
          Start Taking Attendance
        </button>
      </form>
    </div>
  );
}

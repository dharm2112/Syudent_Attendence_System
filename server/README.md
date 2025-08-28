# Smart Attendance System - Server

A comprehensive attendance management system built with Node.js, Express, and MongoDB. Features QR code-based attendance, real-time reporting, and multi-role user management.

## 🚀 Features

### Core Features
- **User Management**: Support for Students, Teachers, and Administrators
- **Multiple Attendance Methods**: Manual, QR Code, Geolocation-based
- **Real-time Reporting**: Dashboard with analytics and insights
- **Notification System**: Automated reminders and alerts
- **Export Capabilities**: Excel reports with detailed analytics

### Advanced Features
- **QR Code Sessions**: Time-limited attendance sessions with location validation
- **Geolocation Verification**: Location-based attendance marking
- **Comprehensive Analytics**: Attendance trends, patterns, and predictions
- **Subject Management**: Complete CRUD operations for subjects and enrollment
- **Notification Broadcasting**: System-wide announcements and targeted messaging

## 🛠️ Technology Stack

- **Backend**: Node.js, Express.js
- **Database**: MongoDB with Mongoose ODM
- **Authentication**: JWT (JSON Web Tokens)
- **QR Code Generation**: qrcode library
- **Report Generation**: xlsx, moment.js
- **Testing**: Jest, Supertest, MongoDB Memory Server
- **Validation**: Custom middleware and Mongoose validators

## 📋 Prerequisites

- Node.js (v14 or higher)
- MongoDB (v4.4 or higher)
- npm or yarn package manager

## ⚙️ Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd smart-attendance-system/server
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment Configuration**
   Create a `.env` file in the server directory:
   ```env
   # Database
   MONGODB_URI=mongodb://localhost:27017/smart-attendance
   
   # JWT Secret
   JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
   
   # Server Configuration
   PORT=5000
   NODE_ENV=development
   
   # Frontend URL (for CORS)
   FRONTEND_URL=http://localhost:3000
   
   # Email Configuration (Optional)
   EMAIL_HOST=smtp.gmail.com
   EMAIL_PORT=587
   EMAIL_USER=your-email@gmail.com
   EMAIL_PASS=your-app-password
   ```

4. **Start the server**
   ```bash
   # Development mode with auto-restart
   npm run dev
   
   # Production mode
   npm start
   ```

## 🧪 Testing

The project includes comprehensive test coverage:

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Generate coverage report
npm run test:coverage
```

### Test Structure
- **Unit Tests**: Models, utilities, middleware
- **Integration Tests**: API endpoints, database operations
- **Mocking**: In-memory MongoDB for isolated testing

## 📚 API Documentation

### Authentication Endpoints

#### Register User
```http
POST /api/auth/register
Content-Type: application/json

{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "password123",
  "role": "student",
  "studentId": "STU001",
  "department": "Computer Science",
  "semester": 3
}
```

#### Login
```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "john@example.com",
  "password": "password123"
}
```

#### Get Profile
```http
GET /api/auth/profile
Authorization: Bearer <jwt-token>
```

### Attendance Endpoints

#### Mark Attendance (Manual)
```http
POST /api/attendance/mark
Authorization: Bearer <jwt-token>
Content-Type: application/json

{
  "subject": "Mathematics",
  "semester": 3,
  "academicYear": "2024-25",
  "classSession": {
    "startTime": "09:00",
    "endTime": "10:00",
    "room": "Room 101"
  },
  "status": "present",
  "method": "manual"
}
```

#### Get My Attendance
```http
GET /api/attendance/my-attendance?page=1&limit=10
Authorization: Bearer <jwt-token>
```

### QR Code Attendance

#### Create QR Session
```http
POST /api/qr-attendance/sessions
Authorization: Bearer <jwt-token>
Content-Type: application/json

{
  "subjectId": "507f1f77bcf86cd799439011",
  "title": "Mathematics Class",
  "description": "Regular mathematics session",
  "duration": 15,
  "location": {
    "coordinates": [77.5946, 12.9716],
    "address": "Room 101"
  },
  "settings": {
    "locationRequired": true,
    "locationRadius": 100
  }
}
```

#### Scan QR Code
```http
POST /api/qr-attendance/scan
Authorization: Bearer <jwt-token>
Content-Type: application/json

{
  "qrData": "{\"type\":\"attendance\",\"sessionId\":\"...\"}",
  "location": {
    "latitude": 12.9716,
    "longitude": 77.5946
  }
}
```

### Reporting Endpoints

#### Generate Attendance Report
```http
POST /api/reports/attendance
Authorization: Bearer <jwt-token>
Content-Type: application/json

{
  "reportType": "analytics",
  "startDate": "2024-01-01",
  "endDate": "2024-12-31",
  "format": "excel"
}
```

#### Dashboard Data
```http
GET /api/reports/dashboard?timeframe=30d
Authorization: Bearer <jwt-token>
```

#### Low Attendance Report
```http
GET /api/reports/low-attendance?threshold=75
Authorization: Bearer <jwt-token>
```

### Subject Management

#### Create Subject
```http
POST /api/subjects
Authorization: Bearer <jwt-token>
Content-Type: application/json

{
  "name": "Advanced Mathematics",
  "code": "MATH301",
  "description": "Advanced mathematical concepts",
  "teacherId": "507f1f77bcf86cd799439012",
  "department": "Mathematics",
  "semester": 6,
  "academicYear": "2024-25",
  "credits": 4,
  "schedule": [
    {
      "day": "Monday",
      "startTime": "09:00",
      "endTime": "10:30",
      "room": "Math Lab 1"
    }
  ]
}
```

#### Enroll Students
```http
POST /api/subjects/507f1f77bcf86cd799439011/enroll
Authorization: Bearer <jwt-token>
Content-Type: application/json

{
  "studentIds": [
    "507f1f77bcf86cd799439013",
    "507f1f77bcf86cd799439014"
  ]
}
```

### Notification System

#### Get Notifications
```http
GET /api/notifications?page=1&limit=20&unreadOnly=true
Authorization: Bearer <jwt-token>
```

#### Broadcast Notification (Admin)
```http
POST /api/notifications/broadcast
Authorization: Bearer <admin-jwt-token>
Content-Type: application/json

{
  "targetRole": "student",
  "type": "system_announcement",
  "title": "System Maintenance",
  "message": "The system will be under maintenance tonight from 12 AM to 2 AM.",
  "priority": "high"
}
```

## 🏗️ Project Structure

```
server/
├── config/           # Configuration files
├── middleware/       # Custom middleware (auth, validation)
├── models/          # Mongoose models
│   ├── User.js
│   ├── Attendance.js
│   ├── Subject.js
│   ├── Notification.js
│   └── QRSession.js
├── routes/          # API route handlers
│   ├── auth.js
│   ├── attendance.js
│   ├── subjects.js
│   ├── qrAttendance.js
│   ├── reports.js
│   └── notifications.js
├── utils/           # Utility functions
│   ├── qrCode.js
│   └── reportGenerator.js
├── tests/           # Test files
├── server.js        # Main application file
├── database.js      # Database connection
└── package.json     # Dependencies and scripts
```

## 🔐 Security Features

- **JWT Authentication**: Secure token-based authentication
- **Role-based Access Control**: Different permissions for students, teachers, and admins
- **Input Validation**: Comprehensive data validation and sanitization
- **Password Hashing**: bcrypt for secure password storage
- **CORS Configuration**: Configurable cross-origin resource sharing
- **Rate Limiting**: Built-in protection against abuse (can be added)

## 📊 Database Schema

### User Model
- Basic information (name, email, password)
- Role-based fields (studentId for students)
- Department and semester information
- Profile image support

### Attendance Model
- Student and teacher references
- Date, time, and status tracking
- Location and method information
- Class session details
- Academic year and semester

### Subject Model
- Subject details and teacher assignment
- Student enrollment management
- Schedule configuration
- QR code session settings

### QR Session Model
- Time-limited attendance sessions
- Location-based validation
- Real-time attendance tracking
- Session statistics and analytics

### Notification Model
- Multi-channel notification support
- Priority and expiration management
- Read status and bulk operations
- Broadcast capabilities

## 🚀 Deployment

### Environment Setup
1. Set `NODE_ENV=production`
2. Configure production MongoDB URI
3. Set strong JWT secret
4. Configure CORS for production domain

### Docker Deployment (Optional)
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 5000
CMD ["npm", "start"]
```

### PM2 Deployment
```bash
npm install -g pm2
pm2 start server.js --name "attendance-api"
pm2 startup
pm2 save
```

## 🔧 Configuration Options

### Environment Variables
- `MONGODB_URI`: Database connection string
- `JWT_SECRET`: Secret key for JWT tokens
- `PORT`: Server port (default: 5000)
- `NODE_ENV`: Environment mode (development/production)
- `FRONTEND_URL`: Frontend application URL for CORS

### Feature Flags
- QR code session duration limits
- Location validation radius
- Notification expiry times
- Report generation limits

## 📈 Performance Considerations

- **Database Indexing**: Optimized queries for attendance and user data
- **Pagination**: All list endpoints support pagination
- **Caching**: In-memory caching for frequently accessed data
- **Background Jobs**: Asynchronous notification processing
- **Error Handling**: Comprehensive error catching and logging

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

### Development Guidelines
- Follow ESLint configuration
- Write tests for new features
- Update documentation
- Use conventional commit messages

## 📝 License

This project is licensed under the ISC License. See the LICENSE file for details.

## 🆘 Support

For support and questions:
- Create an issue in the repository
- Check the documentation
- Review existing issues and discussions

## 🗺️ Roadmap

### Upcoming Features
- [ ] Mobile app integration
- [ ] Biometric authentication
- [ ] Advanced analytics dashboard
- [ ] Email/SMS notifications
- [ ] API versioning
- [ ] Microservices architecture
- [ ] Real-time updates with WebSockets
- [ ] Advanced reporting templates

### Known Issues
- None currently reported

---

**Last Updated**: August 2025
**Version**: 1.0.0

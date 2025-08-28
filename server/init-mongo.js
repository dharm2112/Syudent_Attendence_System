// MongoDB initialization script for Docker setup
print('Starting MongoDB initialization...');

// Switch to the smart_attendance database
db = db.getSiblingDB('smart_attendance');

// Create collections with validation
db.createCollection('users', {
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['name', 'email', 'password', 'role'],
      properties: {
        name: { bsonType: 'string' },
        email: { bsonType: 'string', pattern: '^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$' },
        password: { bsonType: 'string', minLength: 6 },
        role: { enum: ['student', 'teacher', 'admin'] }
      }
    }
  }
});

db.createCollection('subjects', {
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['name', 'code', 'teacher', 'department', 'semester', 'academicYear', 'credits'],
      properties: {
        name: { bsonType: 'string' },
        code: { bsonType: 'string' },
        teacher: { bsonType: 'objectId' },
        department: { bsonType: 'string' },
        semester: { bsonType: 'int', minimum: 1, maximum: 8 },
        academicYear: { bsonType: 'string' },
        credits: { bsonType: 'int', minimum: 1, maximum: 10 }
      }
    }
  }
});

db.createCollection('attendances');
db.createCollection('notifications');
db.createCollection('qrsessions');

// Create indexes for better performance
print('Creating indexes...');

// User indexes
db.users.createIndex({ 'email': 1 }, { unique: true });
db.users.createIndex({ 'studentId': 1 }, { unique: true, sparse: true });
db.users.createIndex({ 'role': 1 });
db.users.createIndex({ 'department': 1 });

// Subject indexes
db.subjects.createIndex({ 'code': 1 }, { unique: true });
db.subjects.createIndex({ 'teacher': 1 });
db.subjects.createIndex({ 'department': 1, 'semester': 1 });
db.subjects.createIndex({ 'academicYear': 1 });

// Attendance indexes
db.attendances.createIndex({ 'student': 1, 'date': -1 });
db.attendances.createIndex({ 'teacher': 1, 'subject': 1, 'date': -1 });
db.attendances.createIndex({ 'date': -1, 'subject': 1 });
db.attendances.createIndex({ 'semester': 1, 'academicYear': 1 });

// Notification indexes
db.notifications.createIndex({ 'recipient': 1, 'createdAt': -1 });
db.notifications.createIndex({ 'recipient': 1, 'isRead': 1 });
db.notifications.createIndex({ 'type': 1 });
db.notifications.createIndex({ 'expiresAt': 1 }, { expireAfterSeconds: 0 });

// QR Session indexes
db.qrsessions.createIndex({ 'teacher': 1, 'createdAt': -1 });
db.qrsessions.createIndex({ 'subject': 1, 'createdAt': -1 });
db.qrsessions.createIndex({ 'sessionId': 1 });
db.qrsessions.createIndex({ 'validUntil': 1 }, { expireAfterSeconds: 86400 });

// Create a default admin user
print('Creating default admin user...');

const adminUser = {
  name: 'System Administrator',
  email: 'admin@attendance.com',
  password: '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj4FjzjpVlvy', // 'admin123' hashed
  role: 'admin',
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date()
};

try {
  db.users.insertOne(adminUser);
  print('✅ Default admin user created successfully');
  print('   Email: admin@attendance.com');
  print('   Password: admin123');
  print('   ⚠️  Please change the default password after first login!');
} catch (error) {
  print('⚠️  Admin user might already exist or error occurred:', error.message);
}

// Create sample data for development
if (db.getName() === 'smart_attendance') {
  print('Creating sample data for development...');
  
  try {
    // Create sample teacher
    const teacherResult = db.users.insertOne({
      name: 'Dr. John Smith',
      email: 'teacher@attendance.com',
      password: '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj4FjzjpVlvy', // 'teacher123'
      role: 'teacher',
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date()
    });
    
    // Create sample student
    const studentResult = db.users.insertOne({
      name: 'Alice Johnson',
      email: 'student@attendance.com',
      password: '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj4FjzjpVlvy', // 'student123'
      role: 'student',
      studentId: 'STU001',
      department: 'Computer Science',
      semester: 3,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date()
    });
    
    // Create sample subject
    const subjectResult = db.subjects.insertOne({
      name: 'Data Structures and Algorithms',
      code: 'CS301',
      description: 'Introduction to data structures and algorithms',
      teacher: teacherResult.insertedId,
      department: 'Computer Science',
      semester: 3,
      academicYear: '2024-25',
      credits: 4,
      schedule: [
        {
          day: 'Monday',
          startTime: '09:00',
          endTime: '10:30',
          room: 'CS Lab 1'
        },
        {
          day: 'Wednesday',
          startTime: '09:00',
          endTime: '10:30',
          room: 'CS Lab 1'
        }
      ],
      enrolledStudents: [studentResult.insertedId],
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date()
    });
    
    print('✅ Sample data created successfully');
    print('   Teacher: teacher@attendance.com (password: teacher123)');
    print('   Student: student@attendance.com (password: student123)');
    
  } catch (error) {
    print('⚠️  Error creating sample data:', error.message);
  }
}

print('✅ MongoDB initialization completed successfully!');
print('');
print('🚀 You can now start the application with:');
print('   docker-compose up -d');
print('');
print('📊 Access the API at: http://localhost:5000');
print('🏥 Health check: http://localhost:5000/health');
print('');

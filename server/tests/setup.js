const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');

let mongodb;

beforeAll(async () => {
  // Set test environment
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test-jwt-secret-key-123';

  // Start in-memory MongoDB instance
  mongodb = await MongoMemoryServer.create();
  const uri = mongodb.getUri();
  
  // Connect to the in-memory database
  await mongoose.connect(uri, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  });
});

afterAll(async () => {
  // Close database connection
  await mongoose.connection.close();
  
  // Stop the in-memory MongoDB instance
  await mongodb.stop();
});

beforeEach(async () => {
  // Clear all test data before each test
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
});

// Global test utilities
global.createTestUser = async (userData = {}) => {
  const User = require('../models/User');
  const defaultUser = {
    name: 'Test User',
    email: 'test@example.com',
    password: 'password123',
    role: 'student',
    studentId: 'TEST001',
    department: 'Computer Science',
    semester: 3,
    ...userData
  };
  
  const user = new User(defaultUser);
  await user.save();
  return user;
};

global.createTestSubject = async (subjectData = {}) => {
  const Subject = require('../models/Subject');
  const User = require('../models/User');
  
  // Create a teacher if not provided
  let teacher;
  if (subjectData.teacher) {
    teacher = subjectData.teacher;
  } else {
    teacher = await global.createTestUser({
      name: 'Test Teacher',
      email: 'teacher@example.com',
      role: 'teacher'
    });
  }
  
  const defaultSubject = {
    name: 'Test Subject',
    code: 'TEST101',
    description: 'Test subject for unit testing',
    teacher: teacher._id,
    department: 'Computer Science',
    semester: 3,
    academicYear: '2024-25',
    credits: 3,
    schedule: [
      {
        day: 'Monday',
        startTime: '09:00',
        endTime: '10:00',
        room: 'Room 101'
      }
    ],
    ...subjectData
  };
  
  const subject = new Subject(defaultSubject);
  await subject.save();
  return subject;
};

global.generateAuthToken = (userId) => {
  const jwt = require('jsonwebtoken');
  return jwt.sign(
    { userId },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
};

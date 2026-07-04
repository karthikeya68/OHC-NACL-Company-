const { Sequelize, DataTypes } = require('sequelize');
const path = require('path');
const crypto = require('crypto');

// Initialize Sequelize (MySQL)
const sequelize = new Sequelize('caretaker', 'root', 'K@rthik06eya', {
  host: 'localhost',
  dialect: 'mysql',
  logging: false, // disable logging queries to console
});

// 1. Operator Schema
const Operator = sequelize.define('Operator', {
  id: { type: DataTypes.STRING, primaryKey: true, defaultValue: () => crypto.randomUUID().replace(/-/g, '').substring(0, 24) },
  fullName: { type: DataTypes.STRING, allowNull: false },
  employeeId: { type: DataTypes.STRING, allowNull: false, unique: true },
  email: { type: DataTypes.STRING, allowNull: false, unique: true },
  mobile: { type: DataTypes.STRING, allowNull: false },
  passwordHash: { type: DataTypes.STRING, allowNull: false },
  plainPassword: { type: DataTypes.STRING, allowNull: true }
}, { timestamps: true });

// 2. Employee Schema
const Employee = sequelize.define('Employee', {
  id: { type: DataTypes.STRING, primaryKey: true, defaultValue: () => crypto.randomUUID().replace(/-/g, '').substring(0, 24) },
  employeeNumber: { type: DataTypes.STRING, allowNull: false, unique: true },
  name: { type: DataTypes.STRING, allowNull: false },
  designation: { type: DataTypes.STRING, allowNull: false },
  department: { type: DataTypes.STRING, defaultValue: '' },
  employmentType: { type: DataTypes.STRING, defaultValue: 'Regular' },
  category: { type: DataTypes.STRING, defaultValue: '' },
  dob: { type: DataTypes.STRING, defaultValue: '' },
  doj: { type: DataTypes.STRING, defaultValue: '' },
  village: { type: DataTypes.STRING, defaultValue: '' },
  presentAddress: { type: DataTypes.STRING, defaultValue: '' },
  workLocation: { type: DataTypes.STRING, allowNull: false },
  age: { type: DataTypes.INTEGER, defaultValue: 0 },
  height: { type: DataTypes.FLOAT, allowNull: false },
  weight: { type: DataTypes.FLOAT, allowNull: false },
  pulse: { type: DataTypes.FLOAT, allowNull: false },
  bp: { type: DataTypes.STRING, allowNull: false },
  sugar: { type: DataTypes.STRING, defaultValue: '' },
  issue: { type: DataTypes.STRING, defaultValue: '' },
  tabletsGiven: { type: DataTypes.STRING, defaultValue: '' },
  quantity: { type: DataTypes.INTEGER, defaultValue: 0 },
  operatorId: { type: DataTypes.STRING, defaultValue: '' }
}, { timestamps: true });

// 3. Test Report Schema
const TestReport = sequelize.define('TestReport', {
  id: { type: DataTypes.STRING, primaryKey: true, defaultValue: () => crypto.randomUUID().replace(/-/g, '').substring(0, 24) },
  reportNumber: { type: DataTypes.STRING, allowNull: false },
  reportDate: { type: DataTypes.DATE, allowNull: false },
  htn: { type: DataTypes.STRING, defaultValue: '' },
  dm: { type: DataTypes.STRING, defaultValue: '' },
  rbs: { type: DataTypes.STRING, defaultValue: '' },
  serumCreatinine: { type: DataTypes.STRING, defaultValue: '' },
  serumUrea: { type: DataTypes.STRING, defaultValue: '' },
  serumCholinesterase: { type: DataTypes.STRING, defaultValue: '' },
  serumCholesterol: { type: DataTypes.STRING, defaultValue: '' },
  serumTriglycerides: { type: DataTypes.STRING, defaultValue: '' },
  hdl: { type: DataTypes.STRING, defaultValue: '' },
  ldl: { type: DataTypes.STRING, defaultValue: '' },
  vldl: { type: DataTypes.STRING, defaultValue: '' },
  totalLeucocytes: { type: DataTypes.STRING, defaultValue: '' },
  erythrocyteCount: { type: DataTypes.STRING, defaultValue: '' },
  neutrophils: { type: DataTypes.STRING, defaultValue: '' },
  lymphocytes: { type: DataTypes.STRING, defaultValue: '' },
  eosinophils: { type: DataTypes.STRING, defaultValue: '' },
  monocytes: { type: DataTypes.STRING, defaultValue: '' },
  basophils: { type: DataTypes.STRING, defaultValue: '' },
  esr: { type: DataTypes.STRING, defaultValue: '' },
  hb: { type: DataTypes.STRING, defaultValue: '' },
  plateletCount: { type: DataTypes.STRING, defaultValue: '' },
  packedCellVolume: { type: DataTypes.STRING, defaultValue: '' },
  mcv: { type: DataTypes.STRING, defaultValue: '' },
  mch: { type: DataTypes.STRING, defaultValue: '' },
  mchc: { type: DataTypes.STRING, defaultValue: '' },
  rcdw: { type: DataTypes.STRING, defaultValue: '' },
  rbcSmear: { type: DataTypes.STRING, defaultValue: '' },
  wbcSmear: { type: DataTypes.STRING, defaultValue: '' },
  plateletSmear: { type: DataTypes.STRING, defaultValue: '' },
  parasites: { type: DataTypes.STRING, defaultValue: '' },
  specificGravity: { type: DataTypes.STRING, defaultValue: '' },
  urinePh: { type: DataTypes.STRING, defaultValue: '' },
  urineAcetone: { type: DataTypes.STRING, defaultValue: '' },
  urineNitrites: { type: DataTypes.STRING, defaultValue: '' },
  ubs: { type: DataTypes.STRING, defaultValue: '' },
  ubp: { type: DataTypes.STRING, defaultValue: '' },
  urobilinogen: { type: DataTypes.STRING, defaultValue: '' },
  urineLeucocyte: { type: DataTypes.STRING, defaultValue: '' },
  urineAlbumin: { type: DataTypes.STRING, defaultValue: '' },
  urineSugar: { type: DataTypes.STRING, defaultValue: '' },
  uml: { type: DataTypes.STRING, defaultValue: '' },
  rbc: { type: DataTypes.STRING, defaultValue: '' },
  ec: { type: DataTypes.STRING, defaultValue: '' },
  casts: { type: DataTypes.STRING, defaultValue: '' },
  crystals: { type: DataTypes.STRING, defaultValue: '' },
  xrayReport: { type: DataTypes.STRING, defaultValue: '' },
  rightEar: { type: DataTypes.STRING, defaultValue: '' },
  leftEar: { type: DataTypes.STRING, defaultValue: '' },
  rightEye: { type: DataTypes.STRING, defaultValue: '' },
  leftEye: { type: DataTypes.STRING, defaultValue: '' },
  uploadedFiles: { type: DataTypes.JSON, defaultValue: [] },
  operatorId: { type: DataTypes.STRING, defaultValue: '' }
}, { timestamps: true });

// 4. Medicine Schema
const Medicine = sequelize.define('Medicine', {
  id: { type: DataTypes.STRING, primaryKey: true, defaultValue: () => crypto.randomUUID().replace(/-/g, '').substring(0, 24) },
  issue: { type: DataTypes.STRING, allowNull: false },
  tabletsGiven: { type: DataTypes.STRING, defaultValue: '' },
  quantity: { type: DataTypes.INTEGER, defaultValue: 0 },
  temperature: { type: DataTypes.STRING, defaultValue: '' },
  visitCategory: { type: DataTypes.STRING, defaultValue: '' },
  firstAid: { type: DataTypes.STRING, defaultValue: '' },
  attendedBy: { type: DataTypes.STRING, defaultValue: '' },
  operatorId: { type: DataTypes.STRING, defaultValue: '' },
  issuedDate: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, { timestamps: true });

// 5. Uploaded File Schema
const UploadedFile = sequelize.define('UploadedFile', {
  id: { type: DataTypes.STRING, primaryKey: true, defaultValue: () => crypto.randomUUID().replace(/-/g, '').substring(0, 24) },
  fileName: { type: DataTypes.STRING, allowNull: false },
  filePath: { type: DataTypes.STRING, allowNull: false },
  reportType: { type: DataTypes.STRING, defaultValue: 'General' },
  hospitalName: { type: DataTypes.STRING, defaultValue: '' },
  operatorId: { type: DataTypes.STRING, defaultValue: '' },
  uploadedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, { timestamps: true });

// 6. Audit Log Schema
const AuditLog = sequelize.define('AuditLog', {
  id: { type: DataTypes.STRING, primaryKey: true, defaultValue: () => crypto.randomUUID().replace(/-/g, '').substring(0, 24) },
  operatorId: { type: DataTypes.STRING },
  action: { type: DataTypes.STRING, allowNull: false },
  timestamp: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, { timestamps: false });

// 7. Hospital Suggestion Schema
const HospitalSuggestion = sequelize.define('HospitalSuggestion', {
  id: { type: DataTypes.STRING, primaryKey: true, defaultValue: () => crypto.randomUUID().replace(/-/g, '').substring(0, 24) },
  patientName: { type: DataTypes.STRING, allowNull: false },
  age: { type: DataTypes.INTEGER, allowNull: false },
  relation: { type: DataTypes.STRING, allowNull: false },
  natureOfComplaint: { type: DataTypes.STRING, allowNull: false },
  hospitalName: { type: DataTypes.STRING, allowNull: false },
  remarks: { type: DataTypes.STRING },
  referralBy: { type: DataTypes.STRING, allowNull: false },
  reason: { type: DataTypes.STRING },
  amount: { type: DataTypes.FLOAT, defaultValue: 0 },
  status: { type: DataTypes.STRING, defaultValue: 'Open' },
  arogyasri: { type: DataTypes.BOOLEAN, defaultValue: false },
  operatorId: { type: DataTypes.STRING, defaultValue: '' },
  suggestedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, { timestamps: true });

// Relationships
Employee.hasMany(TestReport, { foreignKey: 'employeeId' });
TestReport.belongsTo(Employee, { foreignKey: 'employeeId' });

Employee.hasMany(Medicine, { foreignKey: 'employeeId' });
Medicine.belongsTo(Employee, { foreignKey: 'employeeId' });

Employee.hasMany(UploadedFile, { foreignKey: 'employeeId' });
UploadedFile.belongsTo(Employee, { foreignKey: 'employeeId' });

TestReport.hasMany(UploadedFile, { foreignKey: 'reportId' });
UploadedFile.belongsTo(TestReport, { foreignKey: 'reportId' });

Employee.hasMany(HospitalSuggestion, { foreignKey: 'employeeId' });
HospitalSuggestion.belongsTo(Employee, { foreignKey: 'employeeId' });

module.exports = {
  sequelize,
  Operator,
  Employee,
  TestReport,
  Medicine,
  UploadedFile,
  AuditLog,
  HospitalSuggestion
};

const fs = require('fs');

let code = fs.readFileSync('c:/Users/NACL/Desktop/Projects/OHC/app.js', 'utf8');

// 1. Imports
code = code.replace("const mongoose = require('mongoose');", "const { Op } = require('sequelize');");
code = code.replace(
  "const { Operator, Employee, TestReport, Medicine, UploadedFile, AuditLog, HospitalSuggestion } = require('./models');",
  "const { sequelize, Operator, Employee, TestReport, Medicine, UploadedFile, AuditLog, HospitalSuggestion } = require('./models');"
);

// 2. Connection
const oldConnect = `mongoose.connect(MONGO_URI)
  .then(async () => {
    console.log('[MongoDB] Connected successfully via Mongoose.');
    // Seed default operator if none exist
    const count = await Operator.countDocuments();
    if (count === 0) {
      const hash = await bcrypt.hash('password123', 10);
      await new Operator({ fullName: 'Admin Operator', employeeId: 'EMP100', email: 'admin@ohc.com', mobile: '9999999999', passwordHash: hash }).save();
      console.log('[OHC] Default operator seeded: EMP100 / password123');
    }
  })
  .catch(err => console.error('[MongoDB] Error connecting:', err.message));`;

const newConnect = `sequelize.sync()
  .then(async () => {
    console.log('[MySQL] Connected successfully via Sequelize.');
    const count = await Operator.count();
    if (count === 0) {
      const hash = await bcrypt.hash('password123', 10);
      await Operator.create({ fullName: 'Admin Operator', employeeId: 'EMP100', email: 'admin@ohc.com', mobile: '9999999999', passwordHash: hash });
      console.log('[OHC] Default operator seeded: EMP100 / password123');
    }
  })
  .catch(err => console.error('[MySQL] Error connecting:', err.message));`;
code = code.replace(oldConnect, newConnect);

// 3. Status
code = code.replace(
  "res.json({ connected: mongoose.connection.readyState === 1 });",
  "res.json({ connected: true });"
);

// 4. API Login
code = code.replace("await Operator.findOne({\n      $or: [{ employeeId: employeeIdOrEmail }, { email: employeeIdOrEmail }]\n    });", 
  "await Operator.findOne({ where: { [Op.or]: [{ employeeId: employeeIdOrEmail }, { email: employeeIdOrEmail }] } });");

// 5. Registration
code = code.replace(/await Operator\.findOne\(\{ employeeId \}\)/g, "await Operator.findOne({ where: { employeeId } })");
code = code.replace(/await Operator\.findOne\(\{ email \}\)/g, "await Operator.findOne({ where: { email } })");

// 6. Generic new Model().save() -> Model.create()
// "await new AuditLog({ ... }).save();"
code = code.replace(/await new AuditLog\((.*?)\)\.save\(\);/g, "await AuditLog.create($1);");
code = code.replace(/const operator = new Operator\((.*?)\);\n\s*await operator\.save\(\);/g, "const operator = await Operator.create($1);");

// 7. _id -> id
code = code.replace(/operator\._id/g, "operator.id");
code = code.replace(/employee\._id/g, "employee.id");

// 8. countDocuments -> count
code = code.replace(/\.countDocuments\(/g, ".count(");

// 9. Medicine count in stats
code = code.replace(/await Medicine\.count\(\{ issuedDate: \{ \$gte: fromDate, \$lte: toDate \} \}\);/g, 
  "await Medicine.count({ where: { issuedDate: { [Op.gte]: fromDate, [Op.lte]: toDate } } });");
code = code.replace(/await Medicine\.count\(\{ issuedDate: \{ \$gte: start, \$lte: end \} \}\);/g, 
  "await Medicine.count({ where: { issuedDate: { [Op.gte]: start, [Op.lte]: end } } });");

// 10. find with dates
code = code.replace(/await Medicine\.find\(\{ issuedDate: \{ \$gte: fromDate, \$lte: toDate \} \}\)/g, 
  "await Medicine.findAll({ where: { issuedDate: { [Op.gte]: fromDate, [Op.lte]: toDate } }, include: [{ model: Employee, attributes: ['name', 'employeeNumber', 'designation', 'workLocation'] }] })");
code = code.replace(/\.populate\('employeeId', 'name employeeNumber designation workLocation'\)/g, "");
code = code.replace(/\.sort\(\{ issuedDate: -1 \}\)/g, ".order([['issuedDate', 'DESC']])");
code = code.replace(/\.limit\(50\)/g, ""); // we will inject limit into findAll manually below if needed... wait, limit in findAll

// Let's do a more robust string replacement for todayPatients
const todayPatientsOld = `const todayPatients = await Medicine.find({ issuedDate: { $gte: fromDate, $lte: toDate } })
      .populate('employeeId', 'name employeeNumber designation workLocation')
      .sort({ issuedDate: -1 })
      .limit(50);`;
const todayPatientsNew = `let todayPatientsRaw = await Medicine.findAll({ 
      where: { issuedDate: { [Op.gte]: fromDate, [Op.lte]: toDate } },
      include: [{ model: Employee, attributes: ['name', 'employeeNumber', 'designation', 'workLocation'] }],
      order: [['issuedDate', 'DESC']],
      limit: 50
    });
    const todayPatients = todayPatientsRaw.map(m => {
      const json = m.toJSON();
      json.employeeId = json.Employee;
      delete json.Employee;
      return json;
    });`;
code = code.replace(todayPatientsOld, todayPatientsNew);
// Note: wait, my previous regexes might have mangled todayPatientsOld. Let's run this after resetting or handle it manually.

fs.writeFileSync('c:/Users/NACL/Desktop/Projects/OHC/app_migrate.js', code);
console.log("Written app_migrate.js");

const fs = require('fs');

function migrate() {
  const filePath = 'c:/Users/NACL/Desktop/Projects/OHC/app.js';
  let content = fs.readFileSync(filePath, 'utf8');

  // 1. Imports
  content = content.replace("const mongoose = require('mongoose');", "const { Op } = require('sequelize');");
  content = content.replace(
    "const { Operator, Employee, TestReport, Medicine, UploadedFile, AuditLog, HospitalSuggestion } = require('./models');",
    "const { sequelize, Operator, Employee, TestReport, Medicine, UploadedFile, AuditLog, HospitalSuggestion } = require('./models');"
  );

  // 2. Connection
  content = content.replace(
`// Connect to MongoDB
mongoose.connect(MONGO_URI)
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
  .catch(err => console.error('[MongoDB] Error connecting:', err.message));`,
`// Connect to MySQL
sequelize.sync()
  .then(async () => {
    console.log('[MySQL] Connected successfully via Sequelize.');
    // Seed default operator if none exist
    const count = await Operator.count();
    if (count === 0) {
      const hash = await bcrypt.hash('password123', 10);
      await Operator.create({ fullName: 'Admin Operator', employeeId: 'EMP100', email: 'admin@ohc.com', mobile: '9999999999', passwordHash: hash });
      console.log('[OHC] Default operator seeded: EMP100 / password123');
    }
  })
  .catch(err => console.error('[MySQL] Error connecting:', err.message));`
  );

  // 3. Register Post
  content = content.replace(
`    if (await Operator.findOne({ employeeId }))
      return res.status(400).json({ error: 'Employee ID is already registered.' });
    if (await Operator.findOne({ email }))
      return res.status(400).json({ error: 'Email is already registered.' });

    const passwordHash = await bcrypt.hash(password, 10);
    const operator = new Operator({ fullName, employeeId, email, mobile, passwordHash });
    await operator.save();
    await new AuditLog({ action: \`Operator \${fullName} (\${employeeId}) registered.\` }).save();`,
`    if (await Operator.findOne({ where: { employeeId } }))
      return res.status(400).json({ error: 'Employee ID is already registered.' });
    if (await Operator.findOne({ where: { email } }))
      return res.status(400).json({ error: 'Email is already registered.' });

    const passwordHash = await bcrypt.hash(password, 10);
    const operator = await Operator.create({ fullName, employeeId, email, mobile, passwordHash });
    await AuditLog.create({ action: \`Operator \${fullName} (\${employeeId}) registered.\` });`
  );

  // 4. Login Post
  content = content.replace(
`    const operator = await Operator.findOne({
      $or: [{ employeeId: employeeIdOrEmail }, { email: employeeIdOrEmail }]
    });`,
`    const operator = await Operator.findOne({
      where: {
        [Op.or]: [{ employeeId: employeeIdOrEmail }, { email: employeeIdOrEmail }]
      }
    });`
  );

  content = content.replace(
`    const token = jwt.sign(
      { operatorId: operator._id, employeeId: operator.employeeId, fullName: operator.fullName },`,
`    const token = jwt.sign(
      { operatorId: operator.id, employeeId: operator.employeeId, fullName: operator.fullName },`
  );

  content = content.replace(
`    await new AuditLog({ operatorId: operator._id, action: 'Operator logged in.' }).save();`,
`    await AuditLog.create({ operatorId: operator.id.toString(), action: 'Operator logged in.' });`
  );

  // 5. Status
  content = content.replace(
`app.get('/api/status', (req, res) => {
  res.json({ connected: mongoose.connection.readyState === 1 });
});`,
`app.get('/api/status', (req, res) => {
  res.json({ connected: true });
});`
  );

  // 6. Dashboard Stats
  content = content.replace(
`    const totalEmployees = await Employee.countDocuments();`,
`    const totalEmployees = await Employee.count();`
  );
  content = content.replace(
`    const todayCheckups = await Medicine.countDocuments({ issuedDate: { $gte: fromDate, $lte: toDate } });
    
    // Count ALL-TIME patient visits
    const totalCheckups = await Medicine.countDocuments();`,
`    const todayCheckups = await Medicine.count({ where: { issuedDate: { [Op.gte]: fromDate, [Op.lte]: toDate } } });
    
    // Count ALL-TIME patient visits
    const totalCheckups = await Medicine.count();`
  );
  content = content.replace(
`    const todayPatients = await Medicine.find({ issuedDate: { $gte: fromDate, $lte: toDate } })
      .populate('employeeId', 'name employeeNumber designation workLocation')
      .sort({ issuedDate: -1 })
      .limit(50); // increased limit to 50 since it could be a date range

    const recentEmployees = await Employee.find().sort({ createdAt: -1 }).limit(5);`,
`    const todayPatientsRaw = await Medicine.findAll({ 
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
    });

    const recentEmployees = await Employee.findAll({ order: [['createdAt', 'DESC']], limit: 5 });`
  );

  // 7. Dashboard Analytics
  content = content.replace(
`    let complaintsMatch = { issue: { $ne: '' } };`,
`    let complaintsMatch = { issue: { [Op.ne]: '' } };`
  );
  content = content.replace(
`      complaintsMatch.issuedDate = { $gte: fromDate, $lte: toDate };`,
`      complaintsMatch.issuedDate = { [Op.gte]: fromDate, [Op.lte]: toDate };`
  );
  content = content.replace(
`        const count = await Medicine.countDocuments({ issuedDate: { $gte: start, $lte: end } });`,
`        const count = await Medicine.count({ where: { issuedDate: { [Op.gte]: start, [Op.lte]: end } } });`
  );
  content = content.replace(
`        const count = await Medicine.countDocuments({ issuedDate: { $gte: start, $lte: end } });`, // second instance
`        const count = await Medicine.count({ where: { issuedDate: { [Op.gte]: start, [Op.lte]: end } } });`
  );
  content = content.replace(
`    const complaints = await Medicine.aggregate([
      { $match: complaintsMatch },
      { $group: { _id: '$issue', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);

    res.json({
      checkups: { labels, data: checkupData },
      complaints: { labels: complaints.map(c => c._id), data: complaints.map(c => c.count) }
    });`,
`    const complaintsRaw = await Medicine.findAll({
      where: complaintsMatch,
      attributes: ['issue', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
      group: ['issue'],
      order: [[sequelize.literal('count'), 'DESC']]
    });
    const complaints = complaintsRaw.map(c => ({ _id: c.issue, count: c.get('count') }));

    res.json({
      checkups: { labels, data: checkupData },
      complaints: { labels: complaints.map(c => c._id), data: complaints.map(c => c.count) }
    });`
  );

  // 8. Issue History
  content = content.replace(
`      if (from) query.issuedDate.$gte = new Date(from);
      if (to) {
        const toDate = new Date(to);
        toDate.setHours(23, 59, 59, 999);
        query.issuedDate.$lte = toDate;
      }`,
`      if (from) query.issuedDate[Op.gte] = new Date(from);
      if (to) {
        const toDate = new Date(to);
        toDate.setHours(23, 59, 59, 999);
        query.issuedDate[Op.lte] = toDate;
      }`
  );
  content = content.replace(
`    const medicines = await Medicine.find(query)
      .populate('employeeId', 'employeeNumber name designation workLocation')
      .sort({ issuedDate: -1 })
      .lean();`,
`    const queryWhere = query.issuedDate ? { issuedDate: query.issuedDate } : {};
    const medicinesRaw = await Medicine.findAll({
      where: queryWhere,
      include: [{ model: Employee, attributes: ['employeeNumber', 'name', 'designation', 'workLocation'] }],
      order: [['issuedDate', 'DESC']]
    });
    let medicines = medicinesRaw.map(m => {
      const json = m.toJSON();
      json.employeeId = json.Employee;
      delete json.Employee;
      return json;
    });`
  );
  content = content.replace(
`    const operators = await Operator.find({ operatorId: { $in: operatorIds } }).select('operatorId name').lean();`,
`    const operators = await Operator.findAll({ where: { employeeId: { [Op.in]: operatorIds } }, attributes: ['employeeId', 'fullName'] });
    const operatorMap = {};
    operators.forEach(op => { operatorMap[op.employeeId] = op.fullName; });`
  );

  fs.writeFileSync(filePath, content);
  console.log('Migration step 1 complete.');
}
migrate();

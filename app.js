const express = require('express');
const crypto = require('crypto');
global.crypto = crypto;
if (!globalThis.crypto) {
  globalThis.crypto = crypto.webcrypto;
}
const { Op } = require('sequelize');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const net = require('net');
const { sequelize, Operator, Employee, TestReport, Medicine, UploadedFile, AuditLog, HospitalSuggestion } = require('./models');

const PORT_REG = 1290;
const PORT_APP = 9012;
const JWT_SECRET = 'ohc-management-secret-key-2026';

// ==========================================
// FREE PORT FINDER
// ==========================================
function findFreePort(preferredPort) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.listen(preferredPort, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
    server.on('error', () => {
      const s2 = net.createServer();
      s2.listen(0, '127.0.0.1', () => {
        const port = s2.address().port;
        s2.close(() => resolve(port));
      });
    });
  });
}

// Create uploads directory if it doesn't exist
const UPLOADS_DIR = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Multer Storage Configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => { cb(null, UPLOADS_DIR); },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({ storage });

// Connect to MySQL via Sequelize
sequelize.sync()
  .then(async () => {
    console.log('[MySQL] Connected successfully via Sequelize.');
    // Seed default operator if none exist
    const count = await Operator.count();
    if (count === 0) {
      const hash = await bcrypt.hash('password123', 10);
      await Operator.create({ id: crypto.randomUUID().replace(/-/g, '').substring(0, 24), fullName: 'Admin Operator', employeeId: 'EMP100', email: 'admin@ohc.com', mobile: '9999999999', passwordHash: hash });
      console.log('[OHC] Default operator seeded: EMP100 / password123');
    }
  })
  .catch(err => console.error('[MySQL] Error connecting:', err.message));

// ==========================================
// JWT Middleware
// ==========================================
function authMiddleware(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader) return res.status(401).json({ error: 'Access denied. No token provided.' });
  const token = authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Access denied. Invalid token format.' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.operator = decoded;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Invalid or expired token.' });
  }
}

// ==========================================
// ADMIN PORTAL SERVER (PORT 1290)
// ==========================================
const regApp = express();
regApp.use(express.json());
regApp.use(express.static(path.join(__dirname, 'public')));

regApp.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body;
  if (username === 'admin' && password === 'OHC@Application') {
    const token = jwt.sign({ role: 'admin' }, JWT_SECRET, { expiresIn: '2h' });
    return res.json({ success: true, token });
  }
  res.status(401).json({ error: 'Invalid Admin Credentials' });
});

// Admin Auth Middleware
function adminAuthMiddleware(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(403).json({ error: 'Unauthorized: Admin login required' });
  }
  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded.role !== 'admin') throw new Error('Not admin');
    next();
  } catch (err) {
    return res.status(403).json({ error: 'Unauthorized: Invalid or expired admin token' });
  }
}

regApp.get('/api/admin/operators', adminAuthMiddleware, async (req, res) => {
  try {
    const operators = await Operator.findAll({ attributes: ['id', 'fullName', 'employeeId', 'email', 'plainPassword'] });
    res.json({ success: true, operators });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

regApp.get('/api/admin/employees/:id', adminAuthMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const employee = await Employee.findOne({ where: { employeeNumber: id } });
    if (!employee) return res.status(404).json({ error: 'Employee not found' });
    res.json({ success: true, employee: { name: employee.name } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

regApp.post('/api/admin/operators', adminAuthMiddleware, async (req, res) => {
  try {
    const { employeeId, password } = req.body;
    if (!employeeId || !password) return res.status(400).json({ error: 'Employee ID and password are required.' });

    if (await Operator.findOne({ where: { employeeId } }))
      return res.status(400).json({ error: 'Employee ID is already registered as an Operator.' });
    
    const employee = await Employee.findOne({ where: { employeeNumber: employeeId } });
    if (!employee) {
      return res.status(400).json({ error: 'Employee ID not found in database. Please add the employee first.' });
    }

    const fullName = employee.name;
    const email = `${employeeId.toLowerCase()}@ohc.local`;
    const mobile = '0000000000';

    const operator = await Operator.create({ 
      id: crypto.randomUUID().replace(/-/g, '').substring(0, 24), 
      fullName, 
      employeeId, 
      email, 
      mobile, 
      passwordHash: await bcrypt.hash(password, 10),
      plainPassword: password
    });
    await AuditLog.create({ id: crypto.randomUUID().replace(/-/g, '').substring(0, 24), action: `Operator ${fullName} (${employeeId}) created by Admin.` });
    res.status(201).json({ success: true, message: 'Operator assigned successfully.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

regApp.put('/api/admin/operators/:id/password', adminAuthMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { newPassword } = req.body;
    if (!newPassword || newPassword.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    
    const operator = await Operator.findByPk(id);
    if (!operator) return res.status(404).json({ error: 'Operator not found.' });

    operator.passwordHash = await bcrypt.hash(newPassword, 10);
    operator.plainPassword = newPassword;
    await operator.save();
    
    await AuditLog.create({ id: crypto.randomUUID().replace(/-/g, '').substring(0, 24), action: `Admin changed password for operator ${operator.fullName} (${operator.employeeId}).` });
    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

regApp.delete('/api/admin/operators/:id', adminAuthMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const operator = await Operator.findByPk(id);
    if (!operator) return res.status(404).json({ error: 'Operator not found.' });

    await operator.destroy();
    
    await AuditLog.create({ id: crypto.randomUUID().replace(/-/g, '').substring(0, 24), action: `Admin deleted operator ${operator.fullName} (${operator.employeeId}).` });
    res.json({ success: true, message: 'Operator deleted successfully.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

regApp.get(/^(.*)$/, (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin-portal.html'));
});

// ==========================================
// LOGIN & APPLICATION SERVER (PORT 9012)
// ==========================================
const app = express();
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOADS_DIR));

// --- Login ---
app.post('/api/login', async (req, res) => {
  try {
    const { employeeIdOrEmail, password } = req.body;
    if (!employeeIdOrEmail || !password)
      return res.status(400).json({ error: 'Please provide credentials and password.' });

    const operator = await Operator.findOne({
      where: {
        [Op.or]: [{ employeeId: employeeIdOrEmail }, { email: employeeIdOrEmail }]
      }
    });
    if (!operator) return res.status(400).json({ error: 'Invalid Employee ID/Email or Password.' });

    const isMatch = await bcrypt.compare(password, operator.passwordHash);
    if (!isMatch) return res.status(400).json({ error: 'Invalid Employee ID/Email or Password.' });

    const token = jwt.sign(
      { operatorId: operator.id, employeeId: operator.employeeId, fullName: operator.fullName },
      JWT_SECRET,
      { expiresIn: '24h' }
    );
    await AuditLog.create({ id: crypto.randomUUID().replace(/-/g, '').substring(0, 24), operatorId: operator.id.toString(), action: 'Operator logged in.' });
    res.json({ success: true, token, operator: { fullName: operator.fullName, employeeId: operator.employeeId, email: operator.email } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

// --- Status ---
app.get('/api/status', (req, res) => {
  res.json({ connected: true });
});

// --- Dashboard Stats ---
app.get('/api/dashboard/stats', authMiddleware, async (req, res) => {
  try {
    const totalEmployees = await Employee.count();
    
    // Parse from/to dates or default to today
    const now = new Date();
    const fromDate = req.query.from ? new Date(req.query.from) : new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const toDate = req.query.to ? new Date(req.query.to) : new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    // Set hours to cover the full day range
    fromDate.setHours(0, 0, 0, 0);
    toDate.setHours(23, 59, 59, 999);

    // Count patient visits (Medicine records) within the range
    const todayCheckups = await Medicine.count({ where: { issuedDate: { [Op.gte]: fromDate, [Op.lte]: toDate } } });
    
    // Count ALL-TIME patient visits
    const totalCheckups = await Medicine.count();
    
    // Fetch the actual patient visits for the range
    const todayPatientsRaw = await Medicine.findAll({ 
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

    const recentEmployees = await Employee.findAll({ order: [['createdAt', 'DESC']], limit: 5 });
    
    res.json({ totalEmployees, todayCheckups, totalCheckups, todayPatients, recentEmployees });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- Dashboard Analytics ---
app.get('/api/dashboard/analytics', authMiddleware, async (req, res) => {
  try {
    const checkupData = [], labels = [];
    const now = new Date();
    const fromQuery = req.query.from;
    const toQuery = req.query.to;

    let complaintsMatch = { issue: { [Op.ne]: '' } };

    if (fromQuery && toQuery) {
      const fromDate = new Date(fromQuery);
      const toDate = new Date(toQuery);
      fromDate.setHours(0, 0, 0, 0);
      toDate.setHours(23, 59, 59, 999);
      
      complaintsMatch.issuedDate = { [Op.gte]: fromDate, [Op.lte]: toDate };

      // Prevent huge loops if the date range is accidentally too large (limit to 366 days)
      const diffTime = Math.abs(toDate - fromDate);
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      const maxDays = Math.min(diffDays + 1, 366);

      let currentDate = new Date(fromDate);
      for (let i = 0; i < maxDays; i++) {
        const start = new Date(currentDate);
        start.setHours(0, 0, 0, 0);
        const end = new Date(currentDate);
        end.setHours(23, 59, 59, 999);

        const count = await Medicine.count({ where: { issuedDate: { [Op.gte]: start, [Op.lte]: end } } });
        labels.push(currentDate.toLocaleDateString('default', { month: 'short', day: 'numeric' }));
        checkupData.push(count);

        currentDate.setDate(currentDate.getDate() + 1);
      }
    } else {
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), 1);
        d.setMonth(d.getMonth() - i);
        const start = new Date(d.getFullYear(), d.getMonth(), 1);
        const end = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
        const count = await Medicine.count({ where: { issuedDate: { [Op.gte]: start, [Op.lte]: end } } });
        labels.push(d.toLocaleString('default', { month: 'short' }));
        checkupData.push(count);
      }
    }

    const complaintsRaw = await Medicine.findAll({
      where: complaintsMatch,
      attributes: ['issue', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
      group: ['issue'],
      order: [[sequelize.literal('count'), 'DESC']]
    });
    
    const complaints = complaintsRaw.map(c => ({ _id: c.issue, count: c.get('count') }));

    res.json({
      checkups: { labels, data: checkupData },
      complaints: { labels: complaints.map(c => c._id), data: complaints.map(c => c.count) }
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- Issue History ---
app.get('/api/issues/history', authMiddleware, async (req, res) => {
  try {
    const { from, to } = req.query;
    let query = {};
    if (from || to) {
      query.issuedDate = {};
      if (from) query.issuedDate[Op.gte] = new Date(from);
      if (to) {
        const toDate = new Date(to);
        toDate.setHours(23, 59, 59, 999);
        query.issuedDate[Op.lte] = toDate;
      }
    }
    const medicinesRaw = await Medicine.findAll({
      where: query,
      include: [{ model: Employee, attributes: ['employeeNumber', 'name', 'designation', 'workLocation'] }],
      order: [['issuedDate', 'DESC']]
    });
    
    let medicines = medicinesRaw.map(m => {
      const json = m.toJSON();
      json.employeeId = json.Employee;
      delete json.Employee;
      return json;
    });
      
    // Fetch corresponding operator names
    const operatorIds = [...new Set(medicines.map(m => m.operatorId).filter(Boolean))];
    const operators = await Operator.findAll({ where: { employeeId: { [Op.in]: operatorIds } }, attributes: ['employeeId', 'fullName'] });
    const operatorMap = {};
    operators.forEach(op => { operatorMap[op.employeeId] = op.fullName; });
    
    medicines.forEach(m => {
      m.operatorName = operatorMap[m.operatorId] || m.operatorId;
    });

    res.json(medicines);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- Save / Update Employee ---
app.get('/api/employees/all', authMiddleware, async (req, res) => {
  try {
    const employees = await Employee.findAll({ order: [['name', 'ASC']] });
    res.json(employees);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/employees', authMiddleware, async (req, res) => {
  try {
    const {
      name, employeeNumber, designation, department, employmentType, category, dob, workLocation,
      height, weight, pulse, bp, sugar, issue, tabletsGiven, quantity,
      temperature, firstAid, visitCategory,
      remark, attendedBy,
      addReport, reportDate, ...reportData
    } = req.body;

    if (!name || !employeeNumber || !designation || !workLocation)
      return res.status(400).json({ error: 'All compulsory details are required (Name, Emp ID, Designation, Work Location).' });

    let age = Number(req.body.age) || 0;
    if (dob && age === 0) {
      const dobDate = new Date(dob);
      if (!isNaN(dobDate.getTime())) {
        const today = new Date();
        age = today.getFullYear() - dobDate.getFullYear();
        const m = today.getMonth() - dobDate.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < dobDate.getDate())) age--;
      }
    }

    let employee = await Employee.findOne({ where: { employeeNumber } });
    let isNew = false;

    if (!employee) {
      employee = await Employee.create({ id: crypto.randomUUID().replace(/-/g, '').substring(0, 24), name, employeeNumber, designation, department, employmentType, category, dob, workLocation, age, height, weight, pulse, bp, sugar, issue, tabletsGiven, quantity, operatorId: req.operator.operatorId });
      isNew = true;
    } else {
      employee.name = name;
      employee.designation = designation;
      if (department) employee.department = department;
      if (employmentType) employee.employmentType = employmentType;
      if (category) employee.category = category;
      if (dob) employee.dob = dob;
      employee.workLocation = workLocation;
      if (age > 0) employee.age = age;
      employee.height = height || employee.height;
      employee.weight = weight || employee.weight;
      employee.pulse = pulse || employee.pulse;
      employee.bp = bp || employee.bp;
      employee.sugar = sugar || employee.sugar;
      employee.issue = issue || employee.issue;
      employee.tabletsGiven = tabletsGiven || employee.tabletsGiven;
      employee.quantity = quantity || employee.quantity;
      employee.operatorId = req.operator.operatorId;
      await employee.save();
    }

    // Since it's an illness visit, save the Medicine/Visit record
    if (issue || visitCategory) {
      await Medicine.create({ employeeId: employee.id, issue: issue || 'General Visit', tabletsGiven, quantity, temperature, firstAid, visitCategory, attendedBy, operatorId: req.operator.operatorId, issuedDate: new Date() });
    }

    if (addReport) {
      const rDate = reportDate ? new Date(reportDate) : new Date();
      const count = await TestReport.count({ where: { employeeId: employee.id } });
      const reportNumber = `report_${count + 1}_${rDate.toISOString().split('T')[0]}`;
      await TestReport.create({
        employeeId: employee.id, reportNumber, reportDate: rDate, operatorId: req.operator.operatorId,
        htn: reportData.htn || '', dm: reportData.dm || '', rbs: reportData.rbs || '',
        serumCreatinine: reportData.serumCreatinine || '', serumUrea: reportData.serumUrea || '',
        serumCholinesterase: reportData.serumCholinesterase || '', serumCholesterol: reportData.serumCholesterol || '',
        serumTriglycerides: reportData.serumTriglycerides || '', hdl: reportData.hdl || '',
        ldl: reportData.ldl || '', vldl: reportData.vldl || '',
        totalLeucocytes: reportData.totalLeucocytes || '', erythrocyteCount: reportData.erythrocyteCount || '',
        neutrophils: reportData.neutrophils || '', lymphocytes: reportData.lymphocytes || '',
        eosinophils: reportData.eosinophils || '', monocytes: reportData.monocytes || '',
        basophils: reportData.basophils || '', esr: reportData.esr || '', hb: reportData.hb || '',
        plateletCount: reportData.plateletCount || '', packedCellVolume: reportData.packedCellVolume || '',
        mcv: reportData.mcv || '', mch: reportData.mch || '', mchc: reportData.mchc || '',
        rcdw: reportData.rcdw || '', rbcSmear: reportData.rbcSmear || '', wbcSmear: reportData.wbcSmear || '',
        plateletSmear: reportData.plateletSmear || '', parasites: reportData.parasites || '',
        specificGravity: reportData.specificGravity || '', urinePh: reportData.urinePh || '',
        urineAcetone: reportData.urineAcetone || '', urineNitrites: reportData.urineNitrites || '',
        ubs: reportData.ubs || '', ubp: reportData.ubp || '', urobilinogen: reportData.urobilinogen || '',
        urineLeucocyte: reportData.urineLeucocyte || '', urineAlbumin: reportData.urineAlbumin || '',
        urineSugar: reportData.urineSugar || '', uml: reportData.uml || '', rbc: reportData.rbc || '',
        ec: reportData.ec || '', casts: reportData.casts || '', crystals: reportData.crystals || '',
        xrayReport: reportData.xrayReport || '', rightEar: reportData.rightEar || '', leftEar: reportData.leftEar || '',
        rightEye: reportData.rightEye || '', leftEye: reportData.leftEye || '',
        remark: remark || '', attendedBy: attendedBy || ''
      });
      await AuditLog.create({ id: crypto.randomUUID().replace('-','').replace('-','').replace('-','').replace('-','').substring(0, 24), operatorId: req.operator.operatorId, action: `Added test report ${reportNumber} for employee ${employeeNumber}.` });
    }

    await AuditLog.create({ id: crypto.randomUUID().replace('-','').replace('-','').replace('-','').replace('-','').substring(0, 24), operatorId: req.operator.operatorId, action: `${isNew ? 'Created' : 'Updated'} employee ${employeeNumber} (${name}).` });
    res.json({ success: true, employee, isNew });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- Filter Employees by Vitals ---
app.get('/api/employees/filter-vitals', authMiddleware, async (req, res) => {
  try {
    const { bpMin, bpMax, sugarMin, sugarMax, pulseMin, pulseMax } = req.query;
    let employees = await Employee.findAll();
    
    employees = employees.filter(emp => {
      // Pulse filter
      if (pulseMin && emp.pulse < Number(pulseMin)) return false;
      if (pulseMax && emp.pulse > Number(pulseMax)) return false;
      
      // Sugar filter
      if (sugarMin || sugarMax) {
        if (!emp.sugar) return false;
        const sugarVal = Number(emp.sugar);
        if (isNaN(sugarVal)) return false;
        if (sugarMin && sugarVal < Number(sugarMin)) return false;
        if (sugarMax && sugarVal > Number(sugarMax)) return false;
      }
      
      // BP Systolic filter
      if (bpMin || bpMax) {
        if (!emp.bp || emp.bp === 'N/A') return false;
        const systolic = Number(emp.bp.split('/')[0]);
        if (isNaN(systolic)) return false;
        if (bpMin && systolic < Number(bpMin)) return false;
        if (bpMax && systolic > Number(bpMax)) return false;
      }
      
      return true;
    });
    
    res.json(employees);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- Search Employees ---
app.get('/api/employees/search', authMiddleware, async (req, res) => {
  try {
    const { q } = req.query;
    if (!q) return res.json([]);
    const queryStr = `%${q}%`;
    const employees = await Employee.findAll({
      where: {
        [Op.or]: [
          { employeeNumber: { [Op.like]: queryStr } },
          { name: { [Op.like]: queryStr } },
          { designation: { [Op.like]: queryStr } },
          { workLocation: { [Op.like]: queryStr } }
        ]
      }
    });
    res.json(employees);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- Employee reports & meds ---
app.get('/api/employees/:employeeNumber/reports', authMiddleware, async (req, res) => {
  try {
    const { employeeNumber } = req.params;
    const employee = await Employee.findOne({ where: { employeeNumber } });
    if (!employee) return res.status(404).json({ error: 'Employee not found.' });
    const reports = await TestReport.findAll({ where: { employeeId: employee.id }, order: [['reportDate', 'DESC']] });
    const medicines = await Medicine.findAll({ where: { employeeId: employee.id }, order: [['issuedDate', 'DESC']] });
    const uploads = await UploadedFile.findAll({ where: { employeeId: employee.id }, order: [['uploadedAt', 'DESC']] });
    const suggestions = await HospitalSuggestion.findAll({ where: { employeeId: employee.id }, order: [['suggestedAt', 'DESC']] });
    res.json({ employee, reports, medicines, uploads, suggestions });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- Add Test Report ---
app.post('/api/reports', authMiddleware, async (req, res) => {
  try {
    const { employeeNumber, reportDate, ...reportData } = req.body;
    if (!employeeNumber) return res.status(400).json({ error: 'Employee Number is required.' });
    const employee = await Employee.findOne({ where: { employeeNumber } });
    if (!employee) return res.status(404).json({ error: 'Employee not found. Please register employee general details first.' });
    const rDate = reportDate ? new Date(reportDate) : new Date();
    const count = await TestReport.count({ where: { employeeId: employee.id } });
    const reportNumber = `report_${count + 1}_${rDate.toISOString().split('T')[0]}`;
    const testReport = await TestReport.create({ employeeId: employee.id, reportNumber, reportDate: rDate, operatorId: req.operator.operatorId, ...reportData });
    await AuditLog.create({ id: crypto.randomUUID().replace('-','').replace('-','').replace('-','').replace('-','').substring(0, 24), operatorId: req.operator.operatorId, action: `Added test report ${reportNumber} for employee ${employeeNumber}.` });
    res.status(201).json({ success: true, report: testReport });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- Delete Report ---
app.delete('/api/reports/:id', authMiddleware, async (req, res) => {
  try {
    const report = await TestReport.findByPk(req.params.id);
    if (!report) return res.status(404).json({ error: 'Report not found' });
    await report.destroy();
    await AuditLog.create({ id: crypto.randomUUID().replace('-','').replace('-','').replace('-','').replace('-','').substring(0, 24), operatorId: req.operator.operatorId, action: `Deleted test report ${report.reportNumber}.` });
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- Save Hospital Suggestion / Referral ---
app.post('/api/hospital-suggestions', authMiddleware, async (req, res) => {
  try {
    const { employeeNumber, patientName, age, relation, natureOfComplaint, hospitalName, remarks, referralBy } = req.body;
    if (!employeeNumber || !hospitalName || !patientName || !natureOfComplaint || !referralBy) {
      return res.status(400).json({ error: 'Missing required fields.' });
    }
    const employee = await Employee.findOne({ where: { employeeNumber } });
    if (!employee) return res.status(404).json({ error: 'Employee not found.' });

    await HospitalSuggestion.create({
      employeeId: employee.id,
      patientName,
      age: Number(age) || 0,
      relation,
      natureOfComplaint,
      hospitalName,
      remarks,
      referralBy,
      operatorId: req.operator.operatorId
    });
    res.json({ success: true, message: 'Suggestion saved successfully.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/hospital-suggestions/all', authMiddleware, async (req, res) => {
  try {
    const suggestionsRaw = await HospitalSuggestion.findAll({
      include: [{ model: Employee, attributes: ['employeeNumber', 'name', 'designation', 'workLocation', 'age', 'bp'] }],
      order: [['suggestedAt', 'DESC']]
    });
    const suggestions = suggestionsRaw.map(s => {
      const json = s.toJSON();
      json.employeeId = json.Employee;
      delete json.Employee;
      return json;
    });
    res.json(suggestions);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- Get Open Hospital Suggestion ---
app.get('/api/hospital-suggestions/open/:empNumber', authMiddleware, async (req, res) => {
  try {
    const employee = await Employee.findOne({ where: { employeeNumber: req.params.empNumber } });
    if (!employee) return res.status(404).json({ error: 'Employee not found.' });
    
    // Find the most recent open case
    const suggestion = await HospitalSuggestion.findOne({ where: { employeeId: employee.id, status: 'Open' }, order: [['suggestedAt', 'DESC']] });
    if (!suggestion) return res.json({ success: true, suggestion: null });
    
    res.json({ success: true, suggestion });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- File Upload ---
app.post('/api/upload', authMiddleware, upload.single('file'), async (req, res) => {
  try {
    const { employeeNumber, reportId, reportType, hospitalName, suggestionId, amount, closeCase } = req.body;
    if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });
    const employee = await Employee.findOne({ where: { employeeNumber } });
    if (!employee) return res.status(404).json({ error: 'Employee not found.' });
    const relativePath = `/uploads/${req.file.filename}`;
    
    const dateStr = new Date().toISOString().split('T')[0];
    const ext = require('path').extname(req.file.originalname) || '.pdf';
    const customFileName = `${employeeNumber}_${dateStr}${ext}`;
    
    const uploadedFile = await UploadedFile.create({ 
      employeeId: employee.id, 
      reportId: reportId ? reportId : null, 
      fileName: customFileName, 
      filePath: relativePath,
      reportType: reportType || 'General',
      hospitalName: hospitalName || '',
      operatorId: req.operator.operatorId
    });
    
    // If it's a Hospital Report and we have a suggestion ID, update the suggestion
    if (reportType === 'Hospital' && suggestionId) {
      const updateData = {};
      if (amount) updateData.amount = Number(amount);
      if (closeCase === 'true' || closeCase === true) updateData.status = 'Closed';
      await HospitalSuggestion.update(updateData, { where: { id: suggestionId } });
    }
    
    if (reportId) {
      const rep = await TestReport.findByPk(reportId);
      if (rep) {
        const arr = rep.uploadedFiles || [];
        arr.push(relativePath);
        await rep.update({ uploadedFiles: arr });
      }
    }
    res.json({ success: true, file: uploadedFile });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- Bulk Import ---
app.post('/api/import', authMiddleware, async (req, res) => {
  try {
    const rows = req.body.rows;
    if (!Array.isArray(rows) || rows.length === 0)
      return res.status(400).json({ error: 'Invalid import data. Must contain a non-empty rows array.' });

    let createdCount = 0, updatedCount = 0, skippedCount = 0, reportsCreatedCount = 0;
    const errors = [];
    const batchEmpIds = new Set();

    for (let index = 0; index < rows.length; index++) {
        // Normalize row keys to lowercase and trim spaces
        const row = rows[index];
        const cleanRow = {};
        for (const key in row) {
          if (row.hasOwnProperty(key)) {
            cleanRow[key.trim().toLowerCase()] = row[key];
          }
        }

        const name = cleanRow['name of the patient'] || cleanRow['name of the employee'] || cleanRow['full name'] || cleanRow['name'] || cleanRow['employee name'] || 'Unknown';
        const employeeNumber = cleanRow['employee id / number'] || cleanRow['employee id'] || cleanRow['emp no'] || cleanRow['employee number'] || cleanRow['employeenumber'];
        
        if (!employeeNumber) { errors.push(`Row ${index + 1}: Missing Employee ID/Number.`); skippedCount++; continue; }

        // Parse Historical Date
        let recordDate = new Date();
        const rawDate = cleanRow['issued date'] || cleanRow['visit date'] || cleanRow['date'] || cleanRow['date of visit'];
        if (rawDate) {
          const parsed = new Date(rawDate);
          if (!isNaN(parsed.getTime()) && typeof rawDate !== 'number') {
            recordDate = parsed;
          } else if (typeof rawDate === 'number') {
            // Handle Excel serial date format
            recordDate = new Date(Math.round((rawDate - 25569) * 86400 * 1000));
          } else {
            // Check DD-MM-YYYY or DD.MM.YYYY
            const parts = String(rawDate).split(/[-./]/);
            if (parts.length === 3) {
              let year = parseInt(parts[2]);
              if (year < 100) year += 2000;
              const pd = new Date(year, parseInt(parts[1]) - 1, parseInt(parts[0]));
              if (!isNaN(pd.getTime())) recordDate = pd;
            }
          }
        }

        const designation = cleanRow['designation'] || 'General Staff';
        const department = cleanRow['department'] || '';
        const employmentType = cleanRow['regular / contract'] || 'Regular';
        const category = cleanRow['category'] || '';
        let dob = cleanRow['date of birth'] || cleanRow['dob'] || cleanRow['birth date'] || cleanRow['dateofbirth'] || '';
        if (typeof dob === 'number' || (typeof dob === 'string' && /^\\d{5}$/.test(dob))) {
          const serial = Number(dob);
          if (serial > 10000 && serial < 99999) {
             const d = new Date(Math.round((serial - 25569) * 86400 * 1000));
             dob = d.toISOString().split('T')[0];
          }
        } else if (typeof dob === 'string' && dob.includes('T')) {
          dob = dob.split('T')[0];
        }
        const doj = cleanRow['date of joining'] || '';
        const village = cleanRow['village'] || '';
        const presentAddress = cleanRow['present address'] || '';
        const workLocation = cleanRow['work location / area'] || cleanRow['work location'] || cleanRow['working area'] || cleanRow['worklocation'] || 'Industrial Site';
        
        let age = 0;
        if (dob) {
          let dobDate = new Date(dob);
          if (isNaN(dobDate.getTime())) {
            const parts = String(dob).split(/[-./]/);
            if (parts.length === 3) {
              let year = parseInt(parts[2]);
              if (year < 100) year += 1900;
              dobDate = new Date(year, parseInt(parts[1]) - 1, parseInt(parts[0]));
            }
          }
          if (!isNaN(dobDate.getTime())) {
            const today = new Date();
            age = today.getFullYear() - dobDate.getFullYear();
            const m = today.getMonth() - dobDate.getMonth();
            if (m < 0 || (m === 0 && today.getDate() < dobDate.getDate())) age--;
          }
        }
        if (age <= 0) {
          const ageStr = String(cleanRow['age'] || '0').replace(/\\D/g, '');
          age = Number(ageStr) || 0;
        }

        const height = Number(cleanRow['height (cm)'] || cleanRow['height']) || 165;
        const weight = Number(cleanRow['weight (kg)'] || cleanRow['weight']) || 60;
        const pulse = Number(cleanRow['pulse (bpm)'] || cleanRow['pulse']) || 72;
        const bp = cleanRow['blood pressure (bp)'] || cleanRow['bp'] || '120/80';
        
        // Advanced checking for visit details with common variations
        const issue = cleanRow['issue / complaint'] || cleanRow['complaint'] || cleanRow['issue'] || '';
        const tabletsGiven = cleanRow['treatment given'] || cleanRow['treatment'] || cleanRow['tablets given'] || cleanRow['tablets'] || '';
        const quantity = Number(cleanRow['quantity'] || cleanRow['qty']) || 0;
        
        // Handle new lines and spaces in Category (First Aid / General)
        let visitCategory = '';
        for (const k in cleanRow) {
          if (k.includes('first aid') && k.includes('general')) visitCategory = cleanRow[k];
        }
        
        let firstAid = '';
        for (const k in cleanRow) {
          if (k.includes('referred to hospital')) firstAid = cleanRow[k];
        }

        let employee = await Employee.findOne({ where: { employeeNumber: String(employeeNumber) } });
      let isNew = false;

      try {
        if (!employee) {
          employee = await Employee.create({ id: crypto.randomUUID().replace(/-/g, '').substring(0, 24), name, employeeNumber, designation, department, employmentType, category, dob, doj, village, presentAddress, workLocation, age, height, weight, pulse, bp, issue, tabletsGiven, quantity });
          isNew = true;
        } else {
          // Only update basic details if it's the latest info (we'll just overwrite for simplicity on import)
          await employee.update({ name: name !== 'Unknown' ? name : employee.name, designation, department, employmentType, category, dob, doj, village, presentAddress, workLocation, age, height, weight, pulse, bp, issue, tabletsGiven, quantity });
        }
        
        // Ensure we only count employee creation/updates once per batch even if they have multiple rows
        if (!batchEmpIds.has(employeeNumber)) {
          batchEmpIds.add(employeeNumber);
          if (isNew) createdCount++; else updatedCount++;
        }

        // Save historical health issue/medicine visit
        if (issue || (tabletsGiven && quantity > 0) || visitCategory || firstAid) {
          await Medicine.create({ 
            employeeId: employee.id, 
            issue: issue || 'General Visit', 
            tabletsGiven, 
            quantity, 
            visitCategory,
            firstAid,
            issuedDate: recordDate,
            operatorId: req.operator.operatorId 
          });
        }

        // Save historical test report if parameters exist
        const hasReport = row.HTN !== undefined || row.DM !== undefined || row.Rbs !== undefined || row.RBS !== undefined;
        if (hasReport) {
          const count = await TestReport.count({ where: { employeeId: employee.id } });
          const reportNumber = `report_${count + 1}_${recordDate.toISOString().split('T')[0]}`;
          await TestReport.create({
            employeeId: employee.id, reportNumber, reportDate: recordDate,
            htn: String(row.HTN || ''), dm: String(row.DM || ''), rbs: String(row.Rbs || row.RBS || ''),
            serumCreatinine: String(row['Seum creatinine'] || ''), serumUrea: String(row['serum urea'] || '')
          });
          reportsCreatedCount++;
        }
      } catch (err) {
        errors.push(`Row ${index + 1} (${employeeNumber}): ${err.message}`);
        skippedCount++;
      }
    }

    await AuditLog.create({ id: crypto.randomUUID().replace('-','').replace('-','').replace('-','').replace('-','').substring(0, 24), operatorId: req.operator.operatorId, action: `Bulk import: Created ${createdCount}, updated ${updatedCount}, skipped ${skippedCount}.` });
    res.json({ success: true, summary: { totalProcessed: rows.length, created: createdCount, updated: updatedCount, skipped: skippedCount, reportsCreated: reportsCreatedCount, errors } });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- Backup ---
app.get('/api/backup', authMiddleware, async (req, res) => {
  try {
    const backupData = {
      operators: await Operator.findAll(), employees: await Employee.findAll(),
      testReports: await TestReport.findAll(), medicines: await Medicine.findAll(),
      uploadedFiles: await UploadedFile.findAll(), auditLogs: await AuditLog.findAll(),
      backupTimestamp: new Date()
    };
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename=ohc_db_backup.json');
    res.send(JSON.stringify(backupData, null, 2));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- Restore ---
app.post('/api/restore', authMiddleware, async (req, res) => {
  try {
    const backupData = req.body;
    if (!backupData || !backupData.employees)
      return res.status(400).json({ error: 'Invalid backup file structure.' });
    
    if (backupData.employees.length > 0) { 
      await Employee.destroy({ truncate: true }); 
      await Employee.bulkCreate(backupData.employees); 
    }
    if (backupData.testReports && backupData.testReports.length > 0) { 
      await TestReport.destroy({ truncate: true }); 
      await TestReport.bulkCreate(backupData.testReports); 
    }
    if (backupData.medicines && backupData.medicines.length > 0) { 
      await Medicine.destroy({ truncate: true }); 
      await Medicine.bulkCreate(backupData.medicines); 
    }
    
    await AuditLog.create({ id: crypto.randomUUID().replace('-','').replace('-','').replace('-','').replace('-','').substring(0, 24), operatorId: req.operator.operatorId, action: 'Restored database from backup.' });
    res.json({ success: true, message: 'Database restored successfully.' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- Catch-all ---
app.get(/^(.*)$/, (req, res) => {
  if (req.path === '/login.html' || req.path === '/login') {
    res.sendFile(path.join(__dirname, 'public', 'login.html'));
  } else {
    res.sendFile(path.join(__dirname, 'public', 'operator.html'));
  }
});

// ==========================================
// DANGER ZONE ENDPOINTS
// ==========================================
app.delete('/api/danger/employees', authMiddleware, async (req, res) => {
  try {
    await Employee.destroy({ truncate: true });
    res.json({ message: 'Employee data deleted successfully' });
  } catch (error) {
    console.error('Error deleting employee data:', error);
    res.status(500).json({ error: 'Failed to delete employee data' });
  }
});

app.delete('/api/danger/patients', authMiddleware, async (req, res) => {
  try {
    await Medicine.destroy({ truncate: true });
    await TestReport.destroy({ truncate: true });
    await HospitalSuggestion.destroy({ truncate: true });
    res.json({ message: 'Patient data deleted successfully' });
  } catch (error) {
    console.error('Error deleting patient data:', error);
    res.status(500).json({ error: 'Failed to delete patient data' });
  }
});

// ==========================================
// START SERVERS
// ==========================================
(async () => {
  const regPort = await findFreePort(PORT_REG);
  const appPort = await findFreePort(PORT_APP);

  regApp.listen(regPort, () => {
    console.log(`[OHC Service] Admin Portal (Port 1290): http://localhost:${regPort}`);
  });

  app.listen(appPort, () => {
    console.log(`[OHC Service] Operator Login & Medical Dashboard: http://localhost:${appPort}`);
    if (appPort !== PORT_APP) console.log(`  (Note: default port ${PORT_APP} was busy, using ${appPort})`);
  });
})();

const csv = require('csv-parser');
app.post('/api/admin/bulk-import', authMiddleware, upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
  const results = [];
  let newEmployees = 0;
  let newMedicines = 0;
  try {
    await new Promise((resolve, reject) => {
      fs.createReadStream(req.file.path)
        .pipe(csv())
        .on('data', (data) => results.push(data))
        .on('end', () => resolve())
        .on('error', (err) => reject(err));
    });
    for (const row of results) {
      const cleanRow = {};
      for (let key in row) cleanRow[key.trim()] = row[key] ? row[key].trim() : '';
      const empNo = cleanRow['Emp No'] || cleanRow['Emp No.'] || cleanRow['Employee Number'];
      const empName = cleanRow['Name of the Patient'] || cleanRow['Name'];
      if (!empNo || !empName) continue;
      let employee = await Employee.findOne({ where: { employeeNumber: empNo } });
      if (!employee) {
        employee = await Employee.create({
          id: crypto.randomUUID().replace(/-/g, '').substring(0, 24),
          employeeNumber: empNo,
          name: empName,
          designation: cleanRow['Designation'] || 'Unknown',
          department: cleanRow['Department'] || '',
          employmentType: cleanRow['Regular / Contract'] || 'Regular',
          category: cleanRow['Category'] || '',
          workLocation: cleanRow['Worklocation'] || cleanRow['Work Location'] || 'Unknown',
          height: 0, weight: 0, pulse: 0, bp: '120/80'
        });
        newEmployees++;
      }
      let rawDate = cleanRow['Date'];
      let parsedDate = new Date();
      if (rawDate && typeof rawDate === 'string') {
        rawDate = rawDate.replace(/2020(\d)/, '202$1');
        if (rawDate !== 'Invalid date' && rawDate.toLowerCase() !== 'invalid date') {
          let d = new Date(rawDate);
          if (!isNaN(d.getTime())) parsedDate = d;
        }
      }
      await Medicine.create({
        id: crypto.randomUUID().replace(/-/g, '').substring(0, 24),
        employeeId: employee.id,
        issue: cleanRow['complaint'] || cleanRow['Complaint'] || 'General Visit',
        tabletsGiven: cleanRow['Treatment Given'] || '',
        visitCategory: cleanRow['Category (First Aid / General)'] || 'General',
        firstAid: cleanRow['First Aid Done / Referred to Hospital'] || '',
        issuedDate: parsedDate
      });
      newMedicines++;
    }
    fs.unlinkSync(req.file.path);
    res.json({ message: 'Import successful', newEmployees, newMedicines });
  } catch (error) {
    if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    console.error(error);
    res.status(500).json({ message: 'Import failed: ' + error.message });
  }
});

app.post('/api/save-employees', authMiddleware, async (req, res) => {
  try {
    const employees = req.body;
    if (!Array.isArray(employees)) return res.status(400).json({ error: 'Invalid data format' });
    for (const emp of employees) {
      let employee = await Employee.findOne({ where: { employeeNumber: emp.empId } });
      if (!employee) {
        await Employee.create({
          id: crypto.randomUUID().replace(/-/g, '').substring(0, 24),
          employeeNumber: emp.empId,
          name: emp.name,
          designation: 'Unknown',
          department: emp.department || '',
          workLocation: emp.workingArea || '',
          dob: emp.dob || '',
          age: emp.age || 0,
          height: 0, weight: 0, pulse: 0, bp: '120/80'
        });
      } else {
        employee.name = emp.name;
        employee.department = emp.department;
        employee.workLocation = emp.workingArea;
        if (emp.dob) employee.dob = emp.dob;
        if (emp.age) employee.age = emp.age;
        await employee.save();
      }
    }
    res.json({ success: true, message: 'Synced' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

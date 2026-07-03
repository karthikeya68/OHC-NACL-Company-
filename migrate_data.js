const fs = require('fs');
const { sequelize, Operator, Employee, TestReport, Medicine, UploadedFile, AuditLog, HospitalSuggestion } = require('./models');

async function migrate() {
    try {
        console.log('Syncing MySQL Database...');
        await sequelize.sync({ force: true }); // WARNING: This drops existing tables

        console.log('Reading ohc_db_backup...');
        const rawData = fs.readFileSync('C:/Users/NACL/Desktop/OHC_With_SQL/ohc_db_backup_2026-07-02.json', 'utf8');
        const data = JSON.parse(rawData);

        if (data.operators && data.operators.length > 0) {
            console.log(`Migrating ${data.operators.length} operators...`);
            for (const op of data.operators) {
                await Operator.create({
                    id: op._id,
                    fullName: op.fullName,
                    employeeId: op.employeeId,
                    email: op.email,
                    mobile: op.mobile,
                    passwordHash: op.passwordHash,
                    createdAt: op.createdAt
                });
            }
        }

        if (data.employees && data.employees.length > 0) {
            console.log(`Migrating ${data.employees.length} employees...`);
            for (const emp of data.employees) {
                await Employee.create({
                    id: emp._id,
                    employeeNumber: emp.employeeNumber,
                    name: emp.name,
                    designation: emp.designation,
                    department: emp.department,
                    employmentType: emp.employmentType,
                    category: emp.category,
                    dob: emp.dob,
                    doj: emp.doj,
                    village: emp.village,
                    presentAddress: emp.presentAddress,
                    workLocation: emp.workLocation,
                    age: emp.age,
                    height: emp.height,
                    weight: emp.weight,
                    pulse: emp.pulse,
                    bp: emp.bp,
                    sugar: emp.sugar,
                    issue: emp.issue,
                    tabletsGiven: emp.tabletsGiven,
                    quantity: emp.quantity,
                    operatorId: emp.operatorId,
                    createdAt: emp.createdAt,
                    updatedAt: emp.updatedAt
                });
            }
        }

        if (data.testReports && data.testReports.length > 0) {
            console.log(`Migrating ${data.testReports.length} testReports...`);
            for (const tr of data.testReports) {
                await TestReport.create({
                    id: tr._id,
                    employeeId: tr.employeeId,
                    reportNumber: tr.reportNumber,
                    reportDate: tr.reportDate,
                    htn: tr.htn,
                    dm: tr.dm,
                    rbs: tr.rbs,
                    serumCreatinine: tr.serumCreatinine,
                    serumUrea: tr.serumUrea,
                    serumCholinesterase: tr.serumCholinesterase,
                    serumCholesterol: tr.serumCholesterol,
                    serumTriglycerides: tr.serumTriglycerides,
                    hdl: tr.hdl,
                    ldl: tr.ldl,
                    vldl: tr.vldl,
                    totalLeucocytes: tr.totalLeucocytes,
                    erythrocyteCount: tr.erythrocyteCount,
                    neutrophils: tr.neutrophils,
                    lymphocytes: tr.lymphocytes,
                    eosinophils: tr.eosinophils,
                    monocytes: tr.monocytes,
                    basophils: tr.basophils,
                    esr: tr.esr,
                    hb: tr.hb,
                    plateletCount: tr.plateletCount,
                    packedCellVolume: tr.packedCellVolume,
                    mcv: tr.mcv,
                    mch: tr.mch,
                    mchc: tr.mchc,
                    rcdw: tr.rcdw,
                    rbcSmear: tr.rbcSmear,
                    wbcSmear: tr.wbcSmear,
                    plateletSmear: tr.plateletSmear,
                    parasites: tr.parasites,
                    specificGravity: tr.specificGravity,
                    urinePh: tr.urinePh,
                    urineAcetone: tr.urineAcetone,
                    urineNitrites: tr.urineNitrites,
                    ubs: tr.ubs,
                    ubp: tr.ubp,
                    urobilinogen: tr.urobilinogen,
                    urineLeucocyte: tr.urineLeucocyte,
                    urineAlbumin: tr.urineAlbumin,
                    urineSugar: tr.urineSugar,
                    uml: tr.uml,
                    rbc: tr.rbc,
                    ec: tr.ec,
                    casts: tr.casts,
                    crystals: tr.crystals,
                    xrayReport: tr.xrayReport,
                    rightEar: tr.rightEar,
                    leftEar: tr.leftEar,
                    rightEye: tr.rightEye,
                    leftEye: tr.leftEye,
                    uploadedFiles: tr.uploadedFiles || [],
                    operatorId: tr.operatorId,
                    createdAt: tr.createdAt
                });
            }
        }

        if (data.medicines && data.medicines.length > 0) {
            console.log(`Migrating ${data.medicines.length} medicines...`);
            for (const med of data.medicines) {
                let safeDate = null;
                try {
                    let rawDate = med.issuedDate && med.issuedDate.$date ? med.issuedDate.$date : med.issuedDate;
                    if (rawDate && typeof rawDate === 'string') {
                        rawDate = rawDate.replace(/2020(\d)/, '202$1');
                        if (rawDate !== 'Invalid date' && rawDate.toLowerCase() !== 'invalid date') {
                            let d = new Date(rawDate);
                            if (!isNaN(d.getTime())) {
                                safeDate = d;
                            }
                        }
                    } else if (rawDate && rawDate instanceof Date && !isNaN(rawDate.getTime())) {
                        safeDate = rawDate;
                    }
                } catch(e) {}
                
                await Medicine.create({
                    id: med._id,
                    employeeId: med.employeeId,
                    issue: med.issue,
                    tabletsGiven: med.tabletsGiven,
                    quantity: med.quantity,
                    temperature: med.temperature,
                    visitCategory: med.visitCategory,
                    firstAid: med.firstAid,
                    operatorId: med.operatorId,
                    issuedDate: safeDate
                });
            }
        }

        if (data.uploadedFiles && data.uploadedFiles.length > 0) {
            console.log(`Migrating ${data.uploadedFiles.length} uploadedFiles...`);
            for (const uf of data.uploadedFiles) {
                await UploadedFile.create({
                    id: uf._id,
                    employeeId: uf.employeeId,
                    reportId: uf.reportId,
                    fileName: uf.fileName,
                    filePath: uf.filePath,
                    reportType: uf.reportType,
                    hospitalName: uf.hospitalName,
                    operatorId: uf.operatorId,
                    uploadedAt: uf.uploadedAt
                });
            }
        }

        if (data.auditLogs && data.auditLogs.length > 0) {
            console.log(`Migrating ${data.auditLogs.length} auditLogs...`);
            for (const al of data.auditLogs) {
                await AuditLog.create({
                    id: al._id,
                    operatorId: al.operatorId,
                    action: al.action,
                    timestamp: al.timestamp
                });
            }
        }

        console.log('Migration completed successfully.');
    } catch (error) {
        console.error('Error during migration:', error);
    } finally {
        await sequelize.close();
    }
}

migrate();

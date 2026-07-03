const fs = require('fs');
const csv = require('csv-parser');
const crypto = require('crypto');
const { sequelize, Employee, Medicine } = require('./models');

const FILE_PATH = process.argv[2] || 'data.csv';

if (!fs.existsSync(FILE_PATH)) {
    console.error(`Error: File not found at path: ${FILE_PATH}`);
    console.log('Usage: node import_csv.js <path_to_csv_file>');
    process.exit(1);
}

function parseDate(dateStr) {
    if (!dateStr) return null;
    // Attempt standard JS parse
    let d = new Date(dateStr);
    if (!isNaN(d.getTime())) return d;
    return null;
}

async function importData() {
    try {
        console.log('Connecting to MySQL Database...');
        await sequelize.authenticate();
        
        console.log(`Reading CSV file: ${FILE_PATH}`);
        
        const results = [];
        
        // Read and parse CSV
        await new Promise((resolve, reject) => {
            fs.createReadStream(FILE_PATH)
              .pipe(csv())
              .on('data', (data) => results.push(data))
              .on('end', () => resolve())
              .on('error', (err) => reject(err));
        });

        console.log(`Found ${results.length} rows in CSV.`);
        
        let newEmployees = 0;
        let newMedicines = 0;

        for (const row of results) {
            // Trim whitespace from keys and values just in case
            const cleanRow = {};
            for (let key in row) {
                cleanRow[key.trim()] = row[key] ? row[key].trim() : '';
            }

            const empNo = cleanRow['Emp No'] || cleanRow['Emp No.'] || cleanRow['Employee Number'];
            const empName = cleanRow['Name of the Patient'] || cleanRow['Name'];
            
            if (!empNo || !empName) {
                console.log(`Skipping row due to missing Emp No or Name: ${JSON.stringify(cleanRow)}`);
                continue;
            }

            // Find or create employee
            let employee = await Employee.findOne({ where: { employeeNumber: empNo } });
            
            if (!employee) {
                employee = await Employee.create({
                    id: crypto.randomUUID().replace(/-/g, '').substring(0, 24), // Keep it 24 chars to match mongo IDs if needed
                    employeeNumber: empNo,
                    name: empName,
                    designation: cleanRow['Designation'] || 'Unknown',
                    department: cleanRow['Department'] || '',
                    employmentType: cleanRow['Regular / Contract'] || 'Regular',
                    category: cleanRow['Category'] || '',
                    workLocation: cleanRow['Worklocation'] || cleanRow['Work Location'] || 'Unknown',
                    height: 0,
                    weight: 0,
                    pulse: 0,
                    bp: '120/80' // default safe value
                });
                newEmployees++;
            }
            
            // Create Medicine Visit record
            const visitDateStr = cleanRow['Date'];
            let parsedDate = parseDate(visitDateStr) || new Date();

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

        console.log('\n--- Import Complete ---');
        console.log(`New Employees Created: ${newEmployees}`);
        console.log(`New Patient Visits Created: ${newMedicines}`);
        
    } catch (error) {
        console.error('An error occurred during import:', error);
    } finally {
        await sequelize.close();
    }
}

importData();

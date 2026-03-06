const express = require('express');
const app = express();
const http = require('http').Server(app);
const io = require('socket.io')(http);
const QRCode = require('qrcode');
const os = require('os');

app.use(express.static('public'));

// 1. STUDENT DATABASE (Empty - you will register them via the dashboard)
let fullList = []; 

let currentSession = { question: "", answer: "" };

function getLocalIP() {
    const interfaces = os.networkInterfaces();
    for (let name in interfaces) {
        for (let iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) return iface.address;
        }
    }
    return '127.0.0.1';
}

const PORT = 3000;
const IP_ADDR = getLocalIP();

io.on('connection', (socket) => {
    // Sync table data when someone connects
    socket.emit('updateTable', fullList);
    socket.emit('questionUpdate', { question: currentSession.question });

    // --- FIX: REGISTER STUDENT LOGIC ---
    socket.on('addStudent', (data) => {
        if (data.rollNo && data.name) {
            const exists = fullList.find(s => s.id === data.rollNo);
            if (!exists) {
                fullList.push({
                    id: data.rollNo,
                    name: data.name,
                    status: "Absent",
                    presentCount: 0,
                    lastDate: "",
                    time: "--"
                });
                io.emit('updateTable', fullList); // Refresh all dashboards
            }
        }
    });

    // --- FIX: DELETE STUDENT LOGIC ---
    socket.on('removeStudent', (rollNo) => {
        fullList = fullList.filter(s => s.id !== rollNo);
        io.emit('updateTable', fullList); // Refresh all dashboards
    });

    socket.on('setQuestion', (data) => {
        currentSession.question = data.question;
        currentSession.answer = (data.answer || "").toLowerCase().trim();
        const studentUrl = `http://${IP_ADDR}:${PORT}/index.html`;
        QRCode.toDataURL(studentUrl, (err, src) => {
            if (!err) socket.emit('qrGenerated', src);
        });
        io.emit('questionUpdate', { question: currentSession.question });
    });

    socket.on('submitAttendance', (data) => {
        const studentAns = (data.answer || "").toLowerCase().trim();
        const studentName = (data.name || "").toLowerCase().trim();
        
        // Find student by checking if their registered name is in the input
        const student = fullList.find(s => s.name.toLowerCase() === studentName);

        if (studentAns === currentSession.answer && student) {
            student.status = "Present";
            student.time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            student.presentCount++;
            student.lastDate = new Date().toISOString().split('T')[0];
            socket.emit('success');
            io.emit('updateTable', fullList);
        } else {
            socket.emit('error', "Incorrect answer or name not found.");
        }
    });
});

// --- TERMINAL OUTPUT (Only Login Link) ---
http.listen(PORT, () => {
    console.clear();
    console.log(`Server: \x1b[36mhttp://localhost:${PORT}/login.html\x1b[0m`);
});
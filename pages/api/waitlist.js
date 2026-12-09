import fs from 'fs';
import path from 'path';

export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ message: 'Method not allowed' });
    }

    const { email } = req.body;

    if (!email || !email.includes('@')) {
        return res.status(400).json({ message: 'Invalid email address' });
    }

    try {
        const dataDir = path.join(process.cwd(), 'data');
        const filePath = path.join(dataDir, 'waitlist.json');

        // Ensure data directory exists
        if (!fs.existsSync(dataDir)) {
            fs.mkdirSync(dataDir, { recursive: true });
        }

        let waitlist = [];
        if (fs.existsSync(filePath)) {
            const fileContent = fs.readFileSync(filePath, 'utf8');
            try {
                waitlist = JSON.parse(fileContent);
            } catch (e) {
                // If file is corrupt, start fresh (or you could handle error differently)
                waitlist = [];
            }
        }

        // Check for duplicates
        if (waitlist.some(entry => entry.email === email)) {
            return res.status(200).json({ message: 'Email already registered' });
        }

        const newEntry = {
            email,
            timestamp: new Date().toISOString(),
        };

        waitlist.push(newEntry);
        fs.writeFileSync(filePath, JSON.stringify(waitlist, null, 2));

        return res.status(200).json({ message: 'Success' });
    } catch (error) {
        console.error('Waitlist error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}

require('dotenv').config();
const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const { Resend } = require('resend');

const app = express();
const port = process.env.PORT || 3000;

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY);
const resend = new Resend(process.env.RESEND_API_KEY);

app.use(express.json());

app.get('/config', (req, res) => {
    res.json({
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY
    });
});

function getUserSupabase(token) {
    return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
        global: { headers: { Authorization: `Bearer ${token}` } }
    });
    }
app.get('/', (req, res) => {
    res.sendFile(__dirname + '/landing.html');
});

app.get('/login', (req, res) => {
    res.sendFile(__dirname + '/index.html');
});

app.post('/add-invoice', async (req, res) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Not logged in' });

    const userClient = getUserSupabase(token);
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return res.status(401).json({ error: 'Invalid session' });

    const { client_name, client_email, amount, due_date } = req.body;
    const { data, error } = await userClient
        .from('invoices')
        .insert([{ client_name, client_email, amount, due_date, user_id: user.id }])
        .select();

    if (error) return res.status(500).json({ error: error.message });
    res.json({ message: 'Invoice saved successfully!', data });
});

app.get('/get-invoices', async (req, res) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Not logged in' });

    const userClient = getUserSupabase(token);
    const { data, error } = await userClient
        .from('invoices')
        .select('*')
        .order('due_date', { ascending: true });

    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
});

app.post('/update-invoice/:id', async (req, res) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Not logged in' });

    const userClient = getUserSupabase(token);
    const { id } = req.params;
    const { status } = req.body;

    const { error } = await userClient
        .from('invoices')
        .update({ status })
        .eq('id', id);

    if (error) return res.status(500).json({ error: error.message });
    res.json({ message: 'Updated!' });
});

app.delete('/delete-invoice/:id', async (req, res) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Not logged in' });

    const userClient = getUserSupabase(token);
    const { id } = req.params;

    const { error } = await userClient
        .from('invoices')
        .delete()
        .eq('id', id);

    if (error) return res.status(500).json({ error: error.message });
    res.json({ message: 'Invoice deleted!' });
});

app.post('/send-reminder', async (req, res) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Not logged in' });

    const userClient = getUserSupabase(token);
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return res.status(401).json({ error: 'Invalid session' });

    const { client_name, client_email, amount, due_date } = req.body;

    if (!client_email) {
        return res.status(400).json({ error: 'Client email is required to send a reminder.' });
    }

    try {
        const { data, error } = await resend.emails.send({
            from: 'Invoice Tracker <onboarding@resend.dev>',
            to: [client_email],
            subject: `Friendly Reminder: Invoice for ${client_name}`,
            html: `
                <p>Hi ${client_name},</p>
                <p>Hope you're doing well! This is a friendly reminder that an invoice of <strong>$${Number(amount).toFixed(2)}</strong> due on <strong>${due_date}</strong> is still outstanding.</p>
                <p>Please let me know if you have any questions or if it has already been sent.</p>
                <p>Best regards,<br>${user.email}</p>
            `
        });

        if (error) return res.status(500).json({ error: error.message });
        res.json({ message: 'Reminder email sent!', data });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to send email.' });
    }
});

app.listen(port, () => {
    console.log(`🚀 Server is running! Open http://localhost:${port} in your browser.`);
});
require('dotenv').config();
const express = require('express');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const port = 3000;

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY);

app.use(express.json());

// Serve config to frontend
app.get('/config', (req, res) => {
    res.json({
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseAnonKey: process.env.SUPABASE_ANON_KEY
    });
});

// Helper: create a Supabase client scoped to the user's token
function getUserSupabase(token) {
    return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
        global: { headers: { Authorization: `Bearer ${token}` } }
    });
}

app.get('/', (req, res) => {
    res.sendFile(__dirname + '/index.html');
});

app.post('/add-invoice', async (req, res) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Not logged in' });

    const userClient = getUserSupabase(token);
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return res.status(401).json({ error: 'Invalid session' });

    const { client_name, amount, due_date } = req.body;
    const { data, error } = await userClient
        .from('invoices')
        .insert([{ client_name, amount, due_date, user_id: user.id }])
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

app.listen(port, () => {
    console.log(`🚀 Server is running! Open http://localhost:${port} in your browser.`);
});
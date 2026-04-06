require("dotenv").config();

const express = require('express');
const bcrypt = require('bcrypt');
const { MongoClient } = require('mongodb');
const axios = require('axios');
const { Parser } = require('json2csv');
const ExcelJS = require('exceljs');
const path = require('path');
const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.static('public'));

// MongoDB Atlas Connection
const uri = process.env.MONGO_URI;
const client = new MongoClient(uri);
let db;

async function connectDB() {
    try {
        await client.connect();
        db = client.db('EMS');
        console.log('Connected to MongoDB Atlas');
    } catch (error) {
        console.error('MongoDB Atlas connection error:', error);
        process.exit(1);
    }
}

connectDB();

// Collections
const usersCollection = () => db.collection('login');
const transactionsCollection = () => db.collection('transactions');

// OpenRouter API Configuration
const apiUrl = 'https://openrouter.ai/api/v1/chat/completions';
const apiKey = process.env.OPENROUTER_API_KEY;

// Default Route
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'loginpage.html'));
});

// Create Account
app.post('/create-account', async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).json({ message: 'Username and password required' });
    }
    try {
        const existingUser = await usersCollection().findOne({ username });
        if (existingUser) {
            return res.status(400).json({ message: 'Username already exists' });
        }
        const hashedPassword = await bcrypt.hash(password, 10);
        await usersCollection().insertOne({ username, password: hashedPassword });
        await transactionsCollection().insertOne({ username, income: [], expenses: [], bankTransactions: [] });
        return res.status(201).json({ message: 'Account created successfully' });
    } catch (error) {
        console.error('Create account error:', error);
        return res.status(500).json({ message: 'Server error' });
    }
});

// Login
app.post('/login', async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).json({ message: 'Username and password required' });
    }
    try {
        const user = await usersCollection().findOne({ username });
        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({ message: 'Invalid username or password' });
        }
        return res.status(200).json({ message: 'Login successful', username });
    } catch (error) {
        console.error('Login error:', error);
        return res.status(500).json({ message: 'Server error' });
    }
});

// Add Income
app.post('/add-income', async (req, res) => {
    console.log('Received /add-income:', req.body);
    const { username, reason, explanation, amount } = req.body;
    if (!username || !reason || !amount) {
        console.log('Missing fields:', { username, reason, amount });
        return res.status(400).json({ message: 'Missing required fields' });
    }
    try {
        const transaction = { reason, explanation, amount, date: new Date().toISOString(), id: new Date().toISOString() + Math.random().toString(36).substr(2, 9) };
        await transactionsCollection().updateOne(
            { username },
            { $push: { income: transaction } },
            { upsert: true }
        );
        return res.status(201).json({ message: 'Income added successfully', transaction });
    } catch (error) {
        console.error('Add income error:', error);
        return res.status(500).json({ message: 'Server error' });
    }
});

// Add Expense
app.post('/add-expense', async (req, res) => {
    console.log('Received /add-expense:', req.body);
    const { username, reason, explanation, amount } = req.body;
    if (!username || !reason || !amount) {
        console.log('Missing fields:', { username, reason, amount });
        return res.status(400).json({ message: 'Missing required fields' });
    }
    try {
        const transaction = { reason, explanation, amount, date: new Date().toISOString(), id: new Date().toISOString() + Math.random().toString(36).substr(2, 9) };
        await transactionsCollection().updateOne(
            { username },
            { $push: { expenses: transaction } },
            { upsert: true }
        );
        return res.status(201).json({ message: 'Expense added successfully', transaction });
    } catch (error) {
        console.error('Add expense error:', error);
        return res.status(500).json({ message: 'Server error' });
    }
});

// Get Manual Transactions
app.get('/transactions/:username', async (req, res) => {
    const { username } = req.params;
    console.log(`Fetching transactions for ${username}`);
    try {
        const userTransactions = await transactionsCollection().findOne({ username }) || { income: [], expenses: [] };
        return res.status(200).json(userTransactions);
    } catch (error) {
        console.error('Get transactions error:', error);
        return res.status(500).json({ message: 'Server error' });
    }
});

// Get Bank Transactions
app.get('/bank-transactions/:username', async (req, res) => {
    const { username } = req.params;
    console.log(`Fetching bank transactions for ${username}`);
    try {
        const userTransactions = await transactionsCollection().findOne({ username }) || { bankTransactions: [] };
        return res.status(200).json({ bankTransactions: userTransactions.bankTransactions || [] });
    } catch (error) {
        console.error('Get bank transactions error:', error);
        return res.status(500).json({ message: 'Server error' });
    }
});

// Delete Transaction
app.delete('/delete-transaction', async (req, res) => {
    const { username, id, type } = req.body;
    console.log('Delete request received:', { username, id, type });

    if (!username || !id || !type || !['income', 'expenses'].includes(type)) {
        console.log('Validation failed:', { username, id, type });
        return res.status(400).json({ message: 'Username, transaction ID, and type (income/expenses) are required' });
    }

    try {
        const transactionDoc = await transactionsCollection().findOne({ username });
        if (!transactionDoc) {
            console.log('User not found:', username);
            return res.status(404).json({ message: 'User not found' });
        }

        const arrayToUpdate = type === 'income' ? 'income' : 'expenses';
        console.log(`Searching in ${arrayToUpdate} for id: ${id}`);

        const updateResult = await transactionsCollection().updateOne(
            { username },
            { $pull: { [arrayToUpdate]: { id } } },
            { upsert: true }
        );

        console.log('Update result:', updateResult);

        if (updateResult.matchedCount === 0) {
            console.log('No document matched:', username);
            return res.status(404).json({ message: 'No matching user document found' });
        }
        if (updateResult.modifiedCount === 0) {
            console.log('No transaction deleted:', { id, type });
            return res.status(404).json({ message: 'Transaction not found or already deleted' });
        }

        console.log('Transaction deleted successfully');
        return res.status(200).json({ message: 'Transaction deleted successfully' });
    } catch (error) {
        console.error('Delete transaction error:', error);
        return res.status(500).json({ message: 'Server error', error: error.message });
    }
});

// Analyze with OpenRouter API
app.post('/analyze', async (req, res) => {
    const { username, prompt } = req.body;
    if (!username || !prompt) {
        return res.status(400).json({ message: 'Username and prompt required' });
    }
    try {
        const userTransactions = await transactionsCollection().findOne({ username }) || { income: [], expenses: [], bankTransactions: [] };
        const transactionSummary = `
            Income: ${JSON.stringify(userTransactions.income)}
            Expenses: ${JSON.stringify(userTransactions.expenses)}
            Bank Transactions: ${JSON.stringify(userTransactions.bankTransactions || [])}
            User Prompt: ${prompt}
        `;
        console.log('Sending to OpenRouter:', { username, prompt, transactionSummary });

        // Retry mechanism for transient errors
        let attempts = 0;
        const maxAttempts = 3;
        const retryDelay = 1000; // 1 second
        while (attempts < maxAttempts) {
            try {
                const response = await axios.post(
                    apiUrl,
                    {
                        model: 'openai/gpt-4o', // Primary model
                        messages: [
                            { role: 'system', content: 'You are a financial analyst.' },
                            { role: 'user', content: transactionSummary }
                        ],
                        max_tokens: 500
                    },
                    {
                        headers: {
                            'Authorization': `Bearer ${apiKey}`,
                            'Content-Type': 'application/json'
                        }
                    }
                );
                console.log('OpenRouter response:', response.data);
                const analysis = response.data.choices[0].message.content;
                return res.status(200).json({ message: analysis });
            } catch (error) {
                attempts++;
                if (error.response && error.response.status === 404) {
                    // Model not found, try fallback model
                    console.log(`Attempt ${attempts}: Model 'openai/gpt-4o' not found, trying 'anthropic/claude-3.5-sonnet'`);
                    try {
                        const fallbackResponse = await axios.post(
                            apiUrl,
                            {
                                model: 'anthropic/claude-3.5-sonnet', // Fallback model
                                messages: [
                                    { role: 'system', content: 'You are a financial analyst.' },
                                    { role: 'user', content: transactionSummary }
                                ],
                                max_tokens: 500
                            },
                            {
                                headers: {
                                    'Authorization': `Bearer ${apiKey}`,
                                    'Content-Type': 'application/json'
                                }
                            }
                        );
                        console.log('OpenRouter fallback response:', fallbackResponse.data);
                        const analysis = fallbackResponse.data.choices[0].message.content;
                        return res.status(200).json({ message: analysis });
                    } catch (fallbackError) {
                        console.error('Fallback model error:', fallbackError.message);
                        if (attempts === maxAttempts) {
                            throw fallbackError; // Rethrow to main catch block
                        }
                    }
                } else if (error.response && error.response.status === 401) {
                    return res.status(401).json({ message: 'Invalid or unauthorized API key. Generate a new key at https://openrouter.ai/keys.' });
                } else if (error.response && error.response.status === 402) {
                    return res.status(402).json({ message: 'Rate limit exceeded or insufficient credits. Check your OpenRouter account at https://openrouter.ai/credits.' });
                } else if (error.response && error.response.status >= 500) {
                    console.log(`Attempt ${attempts}: Server error, retrying after ${retryDelay}ms...`);
                    if (attempts === maxAttempts) {
                        throw error; // Max attempts reached
                    }
                    await new Promise(resolve => setTimeout(resolve, retryDelay));
                } else {
                    throw error; // Other errors (e.g., network issues)
                }
            }
        }
    } catch (error) {
        console.error('Analyze error details:', {
            message: error.message,
            response: error.response ? error.response.data : 'No response data',
            status: error.response ? error.response.status : 'Unknown'
        });
        return res.status(500).json({ message: 'Server error during analysis. Check logs or try again later.' });
    }
});

// Export Manual Transactions as CSV
app.get('/export/:username', async (req, res) => {
    const { username } = req.params;
    try {
        const userTransactions = await transactionsCollection().findOne({ username }) || { income: [], expenses: [] };
        const allTransactions = [
            ...userTransactions.income.map(t => ({ ...t, type: 'Income' })),
            ...userTransactions.expenses.map(t => ({ ...t, type: 'Expense' }))
        ];
        const csvParser = new Parser();
        const csv = csvParser.parse(allTransactions);
        res.setHeader('Content-disposition', 'attachment; filename=transactions_' + username + '.csv');
        res.set('Content-Type', 'text/csv');
        res.status(200).send(csv);
    } catch (error) {
        console.error('Export error:', error);
        res.status(500).json({ message: 'Export failed' });
    }
});

// Export Bank Transactions as CSV or Excel
app.get('/export-bank/:username', async (req, res) => {
    const { username, startDate, endDate, type, format } = req.query;
    try {
        const userTransactions = await transactionsCollection().findOne({ username }) || { bankTransactions: [] };
        let transactions = userTransactions.bankTransactions || [];

        // Apply filters
        if (startDate) {
            transactions = transactions.filter(t => new Date(t.date) >= new Date(startDate));
        }
        if (endDate) {
            const adjustedEndDate = new Date(endDate);
            adjustedEndDate.setDate(adjustedEndDate.getDate() + 1);
            transactions = transactions.filter(t => new Date(t.date) < adjustedEndDate);
        }
        if (type && type !== 'all') {
            transactions = transactions.filter(t => t.type.toLowerCase() === type.toLowerCase());
        }

        if (format === 'csv') {
            const csvParser = new Parser();
            const csv = csvParser.parse(transactions);
            res.setHeader('Content-disposition', 'attachment; filename=bank_transactions_' + username + '.csv');
            res.set('Content-Type', 'text/csv');
            res.status(200).send(csv);
        } else {
            const workbook = new ExcelJS.Workbook();
            const worksheet = workbook.addWorksheet('Bank Transactions');
            worksheet.columns = [
                { header: 'Type', key: 'type', width: 15 },
                { header: 'Description', key: 'description', width: 25 },
                { header: 'Category', key: 'category', width: 20 },
                { header: 'Amount', key: 'amount', width: 15 },
                { header: 'Date', key: 'date', width: 20 }
            ];
            worksheet.addRows(transactions);
            res.setHeader('Content-disposition', 'attachment; filename=bank_transactions_' + username + '.xlsx');
            res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
            await workbook.xlsx.write(res);
            res.end();
        }
    } catch (error) {
        console.error('Export bank error:', error);
        res.status(500).json({ message: 'Export failed' });
    }
});
// ====================== GOOGLE GMAIL INTEGRATION ======================

// ====================== GOOGLE GMAIL INTEGRATION ======================
const { OAuth2Client } = require('google-auth-library');
const { google } = require('googleapis');

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;

const oauth2Client = new OAuth2Client(GOOGLE_CLIENT_ID);

// Google Gmail Fetch Route
app.post('/google/gmail/fetch', async (req, res) => {
    const { credential } = req.body;
    const username = localStorage.getItem('username') || req.body.username; // fallback

    try {
        // Verify Google ID Token
        const ticket = await oauth2Client.verifyIdToken({
            idToken: credential,
            audience: GOOGLE_CLIENT_ID,
        });
        const payload = ticket.getPayload();

        // Get access token
        const { tokens } = await oauth2Client.getToken(credential);
        oauth2Client.setCredentials(tokens);

        const gmail = google.gmail({ version: 'v1', auth: oauth2Client });

        // Search for bank-related emails
        const gmailRes = await gmail.users.messages.list({
            userId: 'me',
            q: 'from:bank OR subject:(debited OR credited OR transaction OR rupay OR upi OR sbi OR hdfc OR axis)'
        });

        const messages = gmailRes.data.messages || [];
        const parsedTransactions = [];

        for (const msg of messages.slice(0, 20)) {   // Limit to 20 latest
            const message = await gmail.users.messages.get({
                userId: 'me',
                id: msg.id,
                format: 'full'
            });

            const bodyData = message.data.payload.body?.data || 
                            (message.data.payload.parts?.[0]?.body?.data) || '';
            const body = Buffer.from(bodyData, 'base64').toString();

            const transaction = parseBankEmail(body);
            if (transaction) {
                parsedTransactions.push({
                    type: transaction.type,
                    amount: transaction.amount,
                    date: transaction.date,
                    description: transaction.description || 'Bank Transaction',
                    category: 'Bank',
                    id: msg.id
                });
            }
        }

        // Save to MongoDB
        if (parsedTransactions.length > 0) {
            await transactionsCollection().updateOne(
                { username },
                { $push: { bankTransactions: { $each: parsedTransactions } } },
                { upsert: true }
            );
        }

        res.json({ 
            message: `✅ Synced ${parsedTransactions.length} bank transactions from Gmail!`,
            count: parsedTransactions.length 
        });

    } catch (error) {
        console.error('Gmail fetch error:', error);
        res.status(500).json({ message: 'Failed to fetch from Gmail. Make sure you granted permission.' });
    }
});

// Simple email parser
function parseBankEmail(body) {
    const lower = body.toLowerCase();
    let type = null;
    if (lower.includes('debited') || lower.includes('withdrawn') || lower.includes('paid')) type = 'debit';
    if (lower.includes('credited') || lower.includes('deposited') || lower.includes('received')) type = 'credit';
    if (!type) return null;

    const amountMatch = lower.match(/rs\.?\s*(\d+(?:,\d+)*\.?\d*)/) || 
                        lower.match(/inr\.?\s*(\d+(?:,\d+)*\.?\d*)/);
    const dateMatch = lower.match(/(\d{1,2}[-/]\d{1,2}[-/]\d{2,4})/);

    return {
        type: type,
        amount: amountMatch ? parseFloat(amountMatch[1].replace(/,/g, '')) : 0,
        date: dateMatch ? dateMatch[1] : new Date().toISOString().split('T')[0],
        description: body.substring(0, 120)
    };
}
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
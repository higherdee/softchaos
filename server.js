import express from 'express';
import pg from 'pg';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import cors from 'cors';
import bodyParser from 'body-parser';
import dotenv from 'dotenv';
import twilio from 'twilio';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const { Pool } = pg;
const app = express();

// Database connection pool
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// Twilio setup
const twilioClient = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

// JWT middleware
const verifyToken = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token provided' });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
    req.admin = decoded;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Invalid token' });
  }
};

// ============= PUBLIC APIs =============

// Get drop date and current settings (for landing page)
app.get('/api/settings', async (req, res) => {
  try {
    const result = await pool.query('SELECT drop_date, global_password FROM admin_settings ORDER BY id DESC LIMIT 1');
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Settings not found' });
    }
    res.json({
      drop_date: result.rows[0].drop_date,
      global_password: result.rows[0].global_password
    });
  } catch (err) {
    console.error('[v0] Error fetching settings:', err.message);
    res.status(500).json({ error: 'Failed to fetch settings' });
  }
});

// Register a customer
app.post('/api/customers/register', async (req, res) => {
  try {
    const { first_name, phone_number, country_code, country_name, password } = req.body;

    // Validate password against global password
    const settingsResult = await pool.query('SELECT global_password FROM admin_settings ORDER BY id DESC LIMIT 1');
    if (settingsResult.rows.length === 0) {
      return res.status(400).json({ error: 'System not configured' });
    }

    const globalPassword = settingsResult.rows[0].global_password;
    if (password !== globalPassword) {
      return res.status(401).json({ error: 'Invalid password' });
    }

    // Insert customer
    const result = await pool.query(
      'INSERT INTO customers (first_name, phone_number, country_code, country_name) VALUES ($1, $2, $3, $4) RETURNING id, first_name, phone_number',
      [first_name, phone_number, country_code, country_name]
    );

    res.json({
      success: true,
      message: 'Successfully registered for the drop!',
      customer: result.rows[0]
    });
  } catch (err) {
    console.error('[v0] Registration error:', err.message);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// ============= ADMIN APIs =============

// Admin login
app.post('/api/admin/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    // Case-insensitive email search
    const result = await pool.query(
      'SELECT id, email, password_hash FROM admin_users WHERE LOWER(email) = LOWER($1)',
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const admin = result.rows[0];

    // Case-insensitive password comparison
    const passwordMatch = await bcrypt.compare(password.toUpperCase(), admin.password_hash);

    if (!passwordMatch) {
      // Try with original case as fallback
      const fallbackMatch = await bcrypt.compare(password, admin.password_hash);
      if (!fallbackMatch) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }
    }

    // Generate token
    const token = jwt.sign(
      { id: admin.id, email: admin.email },
      process.env.JWT_SECRET || 'your-secret-key',
      { expiresIn: '24h' }
    );

    res.json({
      success: true,
      token,
      admin: { id: admin.id, email: admin.email }
    });
  } catch (err) {
    console.error('[v0] Login error:', err.message);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Get all customers
app.get('/api/admin/customers', verifyToken, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM customers ORDER BY created_at DESC');
    res.json({
      success: true,
      customers: result.rows
    });
  } catch (err) {
    console.error('[v0] Error fetching customers:', err.message);
    res.status(500).json({ error: 'Failed to fetch customers' });
  }
});

// Get admin settings
app.get('/api/admin/settings', verifyToken, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM admin_settings ORDER BY id DESC LIMIT 1');
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Settings not found' });
    }
    res.json({
      success: true,
      settings: result.rows[0]
    });
  } catch (err) {
    console.error('[v0] Error fetching settings:', err.message);
    res.status(500).json({ error: 'Failed to fetch settings' });
  }
});

// Update admin settings (drop date and password)
app.post('/api/admin/settings/update', verifyToken, async (req, res) => {
  try {
    const { drop_date, global_password } = req.body;

    const result = await pool.query(
      'UPDATE admin_settings SET drop_date = $1, global_password = $2, updated_by = $3, updated_at = CURRENT_TIMESTAMP RETURNING *',
      [drop_date, global_password, req.admin.id]
    );

    res.json({
      success: true,
      message: 'Settings updated successfully',
      settings: result.rows[0]
    });
  } catch (err) {
    console.error('[v0] Error updating settings:', err.message);
    res.status(500).json({ error: 'Failed to update settings' });
  }
});

// Send bulk SMS to all customers
app.post('/api/admin/send-sms', verifyToken, async (req, res) => {
  try {
    const customersResult = await pool.query('SELECT * FROM customers');
    const settingsResult = await pool.query('SELECT global_password FROM admin_settings ORDER BY id DESC LIMIT 1');

    const customers = customersResult.rows;
    const password = settingsResult.rows[0]?.global_password || '12345678';

    let successCount = 0;
    let failureCount = 0;
    const errors = [];

    // Send SMS to each customer
    for (const customer of customers) {
      try {
        const phoneNumber = customer.country_code + customer.phone_number;
        const message = `Welcome to Soft Chaos! Your password for the drop is: ${password}`;

        await twilioClient.messages.create({
          body: message,
          from: process.env.TWILIO_PHONE_NUMBER,
          to: phoneNumber
        });

        successCount++;
      } catch (err) {
        failureCount++;
        errors.push(`Customer ${customer.first_name}: ${err.message}`);
      }
    }

    res.json({
      success: true,
      message: `SMS sent to ${successCount} customers`,
      successCount,
      failureCount,
      errors: errors.length > 0 ? errors : undefined
    });
  } catch (err) {
    console.error('[v0] SMS sending error:', err.message);
    res.status(500).json({ error: 'Failed to send SMS' });
  }
});

// Delete a customer
app.delete('/api/admin/customers/:id', verifyToken, async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM customers WHERE id = $1', [id]);
    res.json({ success: true, message: 'Customer deleted' });
  } catch (err) {
    console.error('[v0] Error deleting customer:', err.message);
    res.status(500).json({ error: 'Failed to delete customer' });
  }
});

// ============= STATIC FILES =============

// Serve landing page
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Serve admin dashboard
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// Error handling
app.use((err, req, res, next) => {
  console.error('[v0] Server error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`[v0] Server running on http://localhost:${PORT}`);
});

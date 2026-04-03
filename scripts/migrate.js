import pg from 'pg';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

dotenv.config();

const { Client } = pg;

const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

const migrate = async () => {
  try {
    console.log('[v0] Connecting to database...');
    await client.connect();
    console.log('[v0] Connected successfully');

    // Create tables
    console.log('[v0] Creating tables...');
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS admin_users (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS admin_settings (
        id SERIAL PRIMARY KEY,
        drop_date TIMESTAMP NOT NULL,
        global_password VARCHAR(255) NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_by INT
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS customers (
        id SERIAL PRIMARY KEY,
        first_name VARCHAR(255) NOT NULL,
        phone_number VARCHAR(20) NOT NULL,
        country_code VARCHAR(10) NOT NULL,
        country_name VARCHAR(255) NOT NULL,
        email VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Hash the default password
    const hashedPassword = await bcrypt.hash('SOFTCHAOS122#', 10);
    console.log('[v0] Default password hashed:', hashedPassword);

    // Check if admin user exists
    const adminCheck = await client.query(
      'SELECT id FROM admin_users WHERE email = $1',
      ['softchaos500@gmail.com']
    );

    if (adminCheck.rows.length === 0) {
      console.log('[v0] Creating default admin user...');
      const result = await client.query(
        'INSERT INTO admin_users (email, password_hash) VALUES ($1, $2) RETURNING id',
        ['softchaos500@gmail.com', hashedPassword]
      );
      const adminId = result.rows[0].id;

      // Create default admin settings
      const dropDate = new Date();
      dropDate.setDate(dropDate.getDate() + 11); // 11 days from now
      
      await client.query(
        'INSERT INTO admin_settings (drop_date, global_password, updated_by) VALUES ($1, $2, $3)',
        [dropDate, '12345678', adminId]
      );
      console.log('[v0] Default admin user and settings created');
    } else {
      console.log('[v0] Admin user already exists');
    }

    console.log('[v0] Migration completed successfully');
    await client.end();
    process.exit(0);
  } catch (err) {
    console.error('[v0] Migration failed:', err.message);
    await client.end();
    process.exit(1);
  }
};

migrate();

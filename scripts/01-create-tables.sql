-- Create admin_users table
CREATE TABLE IF NOT EXISTS admin_users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create admin_settings table
CREATE TABLE IF NOT EXISTS admin_settings (
  id SERIAL PRIMARY KEY,
  drop_date TIMESTAMP NOT NULL,
  global_password VARCHAR(255) NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_by INT REFERENCES admin_users(id)
);

-- Create customers table
CREATE TABLE IF NOT EXISTS customers (
  id SERIAL PRIMARY KEY,
  first_name VARCHAR(255) NOT NULL,
  phone_number VARCHAR(20) NOT NULL,
  country_code VARCHAR(10) NOT NULL,
  country_name VARCHAR(255) NOT NULL,
  email VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create password_history table for tracking changes
CREATE TABLE IF NOT EXISTS password_history (
  id SERIAL PRIMARY KEY,
  old_password VARCHAR(255),
  new_password VARCHAR(255),
  changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  changed_by INT REFERENCES admin_users(id)
);

-- Insert default admin user (email: softchaos500@gmail.com, password: SOFTCHAOS122#)
-- Password hash for SOFTCHAOS122# (bcrypt)
INSERT INTO admin_users (email, password_hash) 
VALUES ('softchaos500@gmail.com', '$2b$10$YourHashedPasswordHere')
ON CONFLICT DO NOTHING;

-- Insert default admin settings
INSERT INTO admin_settings (drop_date, global_password, updated_by)
VALUES (NOW() + INTERVAL '11 days', '12345678', 1)
ON CONFLICT DO NOTHING;

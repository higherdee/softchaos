let authToken = null;

const showAlert = (message, type = 'success') => {
  const alert = document.getElementById('dashboardAlert');
  alert.textContent = message;
  alert.className = `alert show alert-${type}`;
  setTimeout(() => {
    alert.classList.remove('show');
  }, 5000);
};

const showLoginAlert = (message, type = 'error') => {
  const alert = document.getElementById('loginAlert');
  alert.textContent = message;
  alert.className = `alert show alert-${type}`;
};

const login = async (e) => {
  e.preventDefault();

  const email = document.getElementById('loginEmail').value;
  const password = document.getElementById('loginPassword').value;

  try {
    const response = await fetch('/api/admin/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email, password })
    });

    const data = await response.json();

    if (response.ok && data.success) {
      authToken = data.token;
      localStorage.setItem('adminToken', authToken);
      showDashboard();
      loadSettings();
      loadCustomers();
    } else {
      showLoginAlert(data.error || 'Login failed', 'error');
    }
  } catch (err) {
    console.error('[v0] Login error:', err.message);
    showLoginAlert('An error occurred. Please try again.', 'error');
  }
};

const logout = () => {
  authToken = null;
  localStorage.removeItem('adminToken');
  document.getElementById('loginScreen').classList.remove('hidden');
  document.getElementById('dashboardScreen').classList.add('hidden');
  document.getElementById('loginForm').reset();
};

const showDashboard = () => {
  document.getElementById('loginScreen').classList.add('hidden');
  document.getElementById('dashboardScreen').classList.remove('hidden');
};

const loadSettings = async () => {
  try {
    const response = await fetch('/api/admin/settings', {
      headers: {
        'Authorization': `Bearer ${authToken}`
      }
    });

    const data = await response.json();

    if (data.success && data.settings) {
      const dropDate = new Date(data.settings.drop_date);
      const isoString = dropDate.toISOString().slice(0, 16);
      document.getElementById('dropDate').value = isoString;
      document.getElementById('globalPassword').value = data.settings.global_password;
    }
  } catch (err) {
    console.error('[v0] Error loading settings:', err.message);
  }
};

const updateSettings = async (e) => {
  e.preventDefault();

  const dropDate = new Date(document.getElementById('dropDate').value);
  const globalPassword = document.getElementById('globalPassword').value;

  if (!globalPassword) {
    showAlert('Password cannot be empty', 'error');
    return;
  }

  try {
    const response = await fetch('/api/admin/settings/update', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify({
        drop_date: dropDate.toISOString(),
        global_password: globalPassword
      })
    });

    const data = await response.json();

    if (response.ok && data.success) {
      showAlert('Settings updated successfully', 'success');
    } else {
      showAlert(data.error || 'Failed to update settings', 'error');
    }
  } catch (err) {
    console.error('[v0] Error updating settings:', err.message);
    showAlert('An error occurred', 'error');
  }
};

const loadCustomers = async () => {
  try {
    const response = await fetch('/api/admin/customers', {
      headers: {
        'Authorization': `Bearer ${authToken}`
      }
    });

    const data = await response.json();

    if (data.success && data.customers) {
      displayCustomers(data.customers);
      document.getElementById('customerCount').textContent = data.customers.length;
    }
  } catch (err) {
    console.error('[v0] Error loading customers:', err.message);
  }
};

const displayCustomers = (customers) => {
  const container = document.getElementById('customersContainer');

  if (customers.length === 0) {
    container.innerHTML = '<div class="empty-state">No customers registered yet</div>';
    return;
  }

  let html = `
    <table class="customers-table">
      <thead>
        <tr>
          <th>Name</th>
          <th>Phone</th>
          <th>Country</th>
          <th>Date Registered</th>
          <th>Action</th>
        </tr>
      </thead>
      <tbody>
  `;

  customers.forEach((customer) => {
    const date = new Date(customer.created_at).toLocaleDateString();
    html += `
      <tr>
        <td>${customer.first_name}</td>
        <td>${customer.country_code}${customer.phone_number}</td>
        <td>${customer.country_name}</td>
        <td>${date}</td>
        <td><button class="delete-btn" onclick="deleteCustomer(${customer.id})">Delete</button></td>
      </tr>
    `;
  });

  html += `
      </tbody>
    </table>
  `;

  container.innerHTML = html;
};

const deleteCustomer = async (id) => {
  if (!confirm('Are you sure you want to delete this customer?')) {
    return;
  }

  try {
    const response = await fetch(`/api/admin/customers/${id}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${authToken}`
      }
    });

    const data = await response.json();

    if (response.ok && data.success) {
      showAlert('Customer deleted successfully', 'success');
      loadCustomers();
    } else {
      showAlert(data.error || 'Failed to delete customer', 'error');
    }
  } catch (err) {
    console.error('[v0] Error deleting customer:', err.message);
    showAlert('An error occurred', 'error');
  }
};

const sendBulkSMS = async () => {
  if (!confirm('Are you sure you want to send SMS to all customers? This will include their password.')) {
    return;
  }

  const btn = event.target;
  btn.disabled = true;
  btn.textContent = 'Sending...';

  try {
    const response = await fetch('/api/admin/send-sms', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${authToken}`
      }
    });

    const data = await response.json();

    if (response.ok && data.success) {
      showAlert(data.message, 'success');
      document.getElementById('lastSms').textContent = new Date().toLocaleDateString();
      if (data.errors && data.errors.length > 0) {
        showAlert(`SMS sent with ${data.failureCount} failures. Check console for details.`, 'info');
      }
    } else {
      showAlert(data.error || 'Failed to send SMS', 'error');
    }
  } catch (err) {
    console.error('[v0] SMS error:', err.message);
    showAlert('An error occurred', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Send SMS to All Customers';
  }
};

// Check if user is already logged in
document.addEventListener('DOMContentLoaded', () => {
  const savedToken = localStorage.getItem('adminToken');
  if (savedToken) {
    authToken = savedToken;
    showDashboard();
    loadSettings();
    loadCustomers();
  }

  // Attach event listeners
  document.getElementById('loginForm').addEventListener('submit', login);
  document.getElementById('settingsForm').addEventListener('submit', updateSettings);
});

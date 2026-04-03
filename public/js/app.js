// Timer functionality
let timerInterval = null;
let dropDateTime = null;

const padZero = (num) => String(num).padStart(2, '0');

const updateTimer = () => {
  if (!dropDateTime) return;

  const now = new Date().getTime();
  const difference = dropDateTime.getTime() - now;

  if (difference <= 0) {
    // Timer has ended
    document.getElementById('days').textContent = '00';
    document.getElementById('hours').textContent = '00';
    document.getElementById('minutes').textContent = '00';
    document.getElementById('seconds').textContent = '00';
    clearInterval(timerInterval);
    return;
  }

  const days = Math.floor(difference / (1000 * 60 * 60 * 24));
  const hours = Math.floor((difference % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const minutes = Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((difference % (1000 * 60)) / 1000);

  document.getElementById('days').textContent = padZero(days);
  document.getElementById('hours').textContent = padZero(hours);
  document.getElementById('minutes').textContent = padZero(minutes);
  document.getElementById('seconds').textContent = padZero(seconds);
};

const formatDate = (date) => {
  const months = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
  const ordinals = ['ST', 'ND', 'RD', 'TH'];
  
  const day = date.getDate();
  const month = months[date.getMonth()];
  const ordinal = day % 10 === 1 && day !== 11 ? ordinals[0] : 
                  day % 10 === 2 && day !== 12 ? ordinals[1] : 
                  day % 10 === 3 && day !== 13 ? ordinals[2] : 
                  ordinals[3];

  return `BIG DROPS, LIMITED STOCK ${day}${ordinal} ${month}`;
};

const fetchSettingsAndInitialize = async () => {
  try {
    const response = await fetch('/api/settings');
    const data = await response.json();

    dropDateTime = new Date(data.drop_date);
    console.log('[v0] Drop date set to:', dropDateTime);

    // Update drop info text
    document.getElementById('dropInfo').textContent = formatDate(dropDateTime);

    // Start timer
    updateTimer();
    timerInterval = setInterval(updateTimer, 1000);
  } catch (err) {
    console.error('[v0] Error fetching settings:', err.message);
    // Fallback to 11 days from now
    dropDateTime = new Date();
    dropDateTime.setDate(dropDateTime.getDate() + 11);
    updateTimer();
    timerInterval = setInterval(updateTimer, 1000);
  }
};

// Populate country select
const populateCountrySelect = () => {
  const select = document.getElementById('countrySelect');
  COUNTRIES.forEach((country) => {
    const option = document.createElement('option');
    option.value = country.dialCode;
    option.dataset.countryCode = country.code;
    option.dataset.countryName = country.name;
    option.textContent = `${country.name} (${country.dialCode})`;
    select.appendChild(option);
  });
  // Set default to US
  select.value = '+1';
};

// Handle country select change
document.getElementById('countrySelect').addEventListener('change', function() {
  // Country code is automatically selected via value
});

// Handle form submission
document.getElementById('registrationForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const firstName = document.getElementById('firstName').value.trim();
  const countrySelect = document.getElementById('countrySelect');
  const countryCode = countrySelect.value;
  const countryName = countrySelect.options[countrySelect.selectedIndex].dataset.countryName;
  const phoneNumber = document.getElementById('phoneNumber').value.trim();
  const password = document.getElementById('password').value;

  const errorMsg = document.getElementById('errorMessage');
  const successMsg = document.getElementById('successMessage');
  const form = document.getElementById('registrationForm');

  // Clear messages
  errorMsg.classList.remove('show');
  successMsg.classList.remove('show');
  errorMsg.textContent = '';

  // Validation
  if (!firstName || !phoneNumber || !password) {
    errorMsg.textContent = 'All fields are required';
    errorMsg.classList.add('show');
    return;
  }

  if (phoneNumber.length < 7) {
    errorMsg.textContent = 'Please enter a valid phone number';
    errorMsg.classList.add('show');
    return;
  }

  try {
    form.classList.add('loading');
    const response = await fetch('/api/customers/register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        first_name: firstName,
        phone_number: phoneNumber,
        country_code: countryCode,
        country_name: countryName,
        password: password
      })
    });

    const data = await response.json();

    if (response.ok && data.success) {
      successMsg.classList.add('show');
      document.getElementById('registrationForm').reset();
      document.getElementById('countrySelect').value = '+1';
    } else {
      errorMsg.textContent = data.error || 'Registration failed';
      errorMsg.classList.add('show');
    }
  } catch (err) {
    console.error('[v0] Registration error:', err.message);
    errorMsg.textContent = 'An error occurred. Please try again.';
    errorMsg.classList.add('show');
  } finally {
    form.classList.remove('loading');
  }
});

// Initialize on page load
document.addEventListener('DOMContentLoaded', () => {
  populateCountrySelect();
  fetchSettingsAndInitialize();
});

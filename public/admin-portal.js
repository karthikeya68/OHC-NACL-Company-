let adminToken = localStorage.getItem('adminToken');

// DOM Elements
const authView = document.getElementById('auth-view');
const dashView = document.getElementById('dashboard-view');
const loginForm = document.getElementById('login-form');
const createOpForm = document.getElementById('create-op-form');
const opsTbody = document.getElementById('ops-tbody');
const toast = document.getElementById('toast');
const toastMsg = document.getElementById('toast-msg');

// Modals
const pwdModal = document.getElementById('pwd-modal');
const pwdForm = document.getElementById('pwd-form');

// Toggle Password
window.togglePwd = function(inputId, iconElement) {
  const input = document.getElementById(inputId);
  if (input.type === 'password') {
    input.type = 'text';
    iconElement.classList.remove('fa-eye');
    iconElement.classList.add('fa-eye-slash');
  } else {
    input.type = 'password';
    iconElement.classList.remove('fa-eye-slash');
    iconElement.classList.add('fa-eye');
  }
};

function showToast(msg, isError = false) {
  toastMsg.textContent = msg;
  toast.style.borderLeftColor = isError ? 'var(--danger)' : 'var(--primary)';
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 3000);
}

function toggleViews() {
  if (adminToken) {
    authView.style.display = 'none';
    dashView.style.display = 'block';
    loadOperators();
  } else {
    authView.style.display = 'block';
    dashView.style.display = 'none';
  }
}

// Login
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const user = document.getElementById('login-user').value;
  const pwd = document.getElementById('login-pwd').value;
  
  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: user, password: pwd })
    });
    
    const data = await res.json();
    if (res.ok && data.token) {
      adminToken = data.token;
      localStorage.setItem('adminToken', adminToken);
      showToast('Logged in successfully!');
      loginForm.reset();
      toggleViews();
    } else {
      showToast(data.error || 'Login failed', true);
    }
  } catch (err) {
    showToast('Network error', true);
  }
});

// Logout
document.getElementById('logout-btn').addEventListener('click', () => {
  adminToken = null;
  localStorage.removeItem('adminToken');
  toggleViews();
});

// Fetch API with Auth
async function authFetch(url, options = {}) {
  if (!options.headers) options.headers = {};
  options.headers['Authorization'] = `Bearer ${adminToken}`;
  
  const res = await fetch(url, options);
  if (res.status === 401 || res.status === 403) {
    adminToken = null;
    localStorage.removeItem('adminToken');
    toggleViews();
    throw new Error('Session expired');
  }
  return res;
}

// Load Operators
async function loadOperators() {
  try {
    const res = await authFetch('/api/admin/operators');
    const data = await res.json();
    if (res.ok) {
      renderOperators(data.operators);
    }
  } catch (err) {
    console.error(err);
  }
}

function renderOperators(ops) {
  opsTbody.innerHTML = '';
  if (ops.length === 0) {
    opsTbody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--text-muted);">No operators assigned yet.</td></tr>`;
    return;
  }
  
  ops.forEach(op => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td style="font-weight: 500;">${op.employeeId}</td>
      <td>${op.fullName}</td>
      <td style="font-family: monospace; color: var(--primary);">${op.plainPassword || '***'}</td>
      <td>
        <div style="display: flex; gap: 0.5rem; justify-content: center;">
          <button class="btn btn-sm" style="background: var(--accent);" onclick="openPwdModal('${op.id}', '${op.fullName}', '${op.employeeId}')">
            <i class="fa-solid fa-key"></i> Reset Password
          </button>
          <button class="btn btn-sm" style="background: var(--danger);" onclick="deleteOperator('${op.id}', '${op.fullName}')">
            <i class="fa-solid fa-trash"></i> Delete
          </button>
        </div>
      </td>
    `;
    opsTbody.appendChild(tr);
  });
}

// Auto Name Lookup
document.getElementById('new-op-empid').addEventListener('blur', async (e) => {
  const empId = e.target.value.trim().toUpperCase();
  const display = document.getElementById('emp-name-display');
  if (!empId) {
    display.textContent = '';
    return;
  }
  
  display.textContent = 'Looking up...';
  display.style.color = 'var(--text-muted)';
  
  try {
    const res = await authFetch(`/api/admin/employees/${empId}`);
    const data = await res.json();
    if (res.ok && data.employee) {
      display.textContent = `Found: ${data.employee.name}`;
      display.style.color = 'var(--primary)';
    } else {
      display.textContent = 'Employee not found in master data.';
      display.style.color = 'var(--danger)';
    }
  } catch (err) {
    display.textContent = 'Error looking up employee.';
    display.style.color = 'var(--danger)';
  }
});

// Create Operator
createOpForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const empId = document.getElementById('new-op-empid').value.trim().toUpperCase();
  const pwd = document.getElementById('new-op-pwd').value;
  const confPwd = document.getElementById('new-op-confpwd').value;
  
  if (pwd !== confPwd) {
    showToast('Passwords do not match', true);
    return;
  }
  
  try {
    const res = await authFetch('/api/admin/operators', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employeeId: empId, password: pwd })
    });
    const data = await res.json();
    if (res.ok) {
      showToast('Operator created successfully!');
      createOpForm.reset();
      loadOperators();
    } else {
      showToast(data.error || 'Failed to create operator', true);
    }
  } catch (err) {
    showToast('Network error', true);
  }
});

// Modal handlers
function openPwdModal(id, name, empid) {
  document.getElementById('pwd-op-id').value = id;
  document.getElementById('pwd-modal-target').textContent = `Resetting password for: ${name} (${empid})`;
  pwdModal.classList.add('active');
}

function closePwdModal() {
  pwdModal.classList.remove('active');
  pwdForm.reset();
}

pwdForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('pwd-op-id').value;
  const newPwd = document.getElementById('new-pwd-val').value;
  const confPwd = document.getElementById('new-pwd-confval').value;
  
  if (newPwd !== confPwd) {
    showToast('Passwords do not match', true);
    return;
  }
  
  try {
    const res = await authFetch(`/api/admin/operators/${id}/password`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newPassword: newPwd })
    });
    const data = await res.json();
    if (res.ok) {
      showToast('Password updated successfully!');
      closePwdModal();
    } else {
      showToast(data.error || 'Update failed', true);
    }
  } catch (err) {
    showToast('Network error', true);
  }
});

// Delete Operator
window.deleteOperator = async function(id, name) {
  if (!confirm(`Are you sure you want to completely remove operator access for ${name}?`)) return;
  
  try {
    const res = await authFetch(`/api/admin/operators/${id}`, {
      method: 'DELETE'
    });
    const data = await res.json();
    if (res.ok) {
      showToast(data.message);
      loadOperators();
    } else {
      showToast(data.error || 'Failed to delete operator', true);
    }
  } catch (err) {
    showToast('Network error', true);
  }
};

// Init
toggleViews();

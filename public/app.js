// AMET NCET-AIDS 2026 - Main Application Logic

let currentAdminKey = '';
let allRegistrations = [];
let currentFee = 500;
let receiptQrInstance = null;

document.addEventListener('DOMContentLoaded', () => {
  // Initialize Lucide Icons
  if (window.lucide) {
    window.lucide.createIcons();
  }

  // Setup Event Listeners
  initCountdown();
  initFormInteractions();
  initFileUploads();
});

/* -------------------------------------------------------------------------
   1. COUNTDOWN TIMER (Conference start: 26 October 2026)
-------------------------------------------------------------------------- */
function initCountdown() {
  const targetDate = new Date('2027-03-13T00:00:00+05:30').getTime();

  function updateTimer() {
    const now = new Date().getTime();
    const distance = targetDate - now;

    if (distance < 0) {
      document.getElementById('countDays').innerText = '00';
      document.getElementById('countHours').innerText = '00';
      document.getElementById('countMinutes').innerText = '00';
      document.getElementById('countSeconds').innerText = '00';
      return;
    }

    const days = Math.floor(distance / (1000 * 60 * 60 * 24));
    const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((distance % (1000 * 60)) / 1000);

    document.getElementById('countDays').innerText = String(days).padStart(2, '0');
    document.getElementById('countHours').innerText = String(hours).padStart(2, '0');
    document.getElementById('countMinutes').innerText = String(minutes).padStart(2, '0');
    document.getElementById('countSeconds').innerText = String(seconds).padStart(2, '0');
  }

  updateTimer();
  setInterval(updateTimer, 1000);
}

/* -------------------------------------------------------------------------
   2. FORM INTERACTIONS & CONDITIONAL LOGIC (Fields 1 to 17)
-------------------------------------------------------------------------- */
function initFormInteractions() {
  // Section A: Designation "Other" Toggle
  const designationRadios = document.querySelectorAll('input[name="designation"]');
  const designationOtherContainer = document.getElementById('designationOtherContainer');
  const designationOtherInput = document.getElementById('designationOther');

  designationRadios.forEach(radio => {
    radio.addEventListener('change', () => {
      if (radio.value === 'Other') {
        designationOtherContainer.classList.remove('hidden');
        designationOtherInput.required = true;
      } else {
        designationOtherContainer.classList.add('hidden');
        designationOtherInput.required = false;
        designationOtherInput.value = '';
      }
    });
  });

  // Section B: "Are you presenting a paper?" Toggle (Conditional Fields 8-12)
  const paperToggles = document.querySelectorAll('input[name="isPresentingPaper"]');
  const paperContainer = document.getElementById('paperDetailsContainer');
  const paperTitle = document.getElementById('paperTitle');
  const abstractFile = document.getElementById('abstractFile');

  paperToggles.forEach(radio => {
    radio.addEventListener('change', () => {
      // Update UI styling for toggle cards
      document.querySelectorAll('.paper-presenting-toggle').forEach(el => {
        el.classList.remove('active-paper-toggle', 'border-amet-navy', 'bg-amet-navy/5');
        el.classList.add('border-slate-200');
        const icon = el.querySelector('.icon-check');
        if (icon) {
          icon.classList.remove('text-amet-navy');
          icon.classList.add('text-slate-400');
        }
      });

      const parentCard = radio.closest('.paper-presenting-toggle');
      if (parentCard) {
        parentCard.classList.add('active-paper-toggle', 'border-amet-navy', 'bg-amet-navy/5');
        parentCard.classList.remove('border-slate-200');
        const icon = parentCard.querySelector('.icon-check');
        if (icon) {
          icon.classList.add('text-amet-navy');
          icon.classList.remove('text-slate-400');
        }
      }

      if (radio.value === 'Yes') {
        paperContainer.classList.remove('hidden');
        paperTitle.required = true;
        abstractFile.required = true;
      } else {
        paperContainer.classList.add('hidden');
        paperTitle.required = false;
        abstractFile.required = false;
      }
    });
  });

  // Section B: Thematic Track "Other" Toggle
  const trackRadios = document.querySelectorAll('input[name="thematicTrack"]');
  const trackOtherContainer = document.getElementById('thematicTrackOtherContainer');
  const trackOtherInput = document.getElementById('thematicTrackOther');

  trackRadios.forEach(radio => {
    radio.addEventListener('change', () => {
      if (radio.value === 'Other') {
        trackOtherContainer.classList.remove('hidden');
        trackOtherInput.required = true;
      } else {
        trackOtherContainer.classList.add('hidden');
        trackOtherInput.required = false;
        trackOtherInput.value = '';
      }
    });
  });

  // Section C: Registration Category & Dynamic Fee Calculation
  const regCategoryRadios = document.querySelectorAll('input[name="registrationCategory"]');
  const regCategoryOtherContainer = document.getElementById('regCategoryOtherContainer');
  const regCategoryOtherInput = document.getElementById('registrationCategoryOther');
  const feeDisplay = document.getElementById('calculatedFeeDisplay');
  const feeInput = document.getElementById('registrationFee');

  regCategoryRadios.forEach(radio => {
    radio.addEventListener('change', () => {
      if (radio.value === 'Other') {
        regCategoryOtherContainer.classList.remove('hidden');
        regCategoryOtherInput.required = true;
      } else {
        regCategoryOtherContainer.classList.add('hidden');
        regCategoryOtherInput.required = false;
        regCategoryOtherInput.value = '';
      }

      const fee = parseInt(radio.getAttribute('data-fee') || '500', 10);
      currentFee = fee;
      feeDisplay.innerText = `₹${fee.toLocaleString('en-IN')}`;
      feeInput.value = fee;
    });
  });

  // Main Form Submission
  const form = document.getElementById('conferenceRegistrationForm');
  form.addEventListener('submit', handleFormSubmit);

}

// Quick Category Selection from Fee Cards above
window.selectCategory = function (categoryName) {
  const targetRadio = document.querySelector(`input[name="registrationCategory"][value="${categoryName}"]`);
  if (targetRadio) {
    targetRadio.checked = true;
    targetRadio.dispatchEvent(new Event('change'));
    const regSection = document.getElementById('register');
    if (regSection) {
      regSection.scrollIntoView({ behavior: 'smooth' });
    }
  }
};

/* -------------------------------------------------------------------------
   3. FILE UPLOADS WITH DRAG & DROP & SIZE PREVIEW
-------------------------------------------------------------------------- */
function initFileUploads() {
  const setupDropzone = (inputId, dropzoneId, placeholderId, selectedId, nameId, sizeId, acceptedExtensions) => {
    const input = document.getElementById(inputId);
    const dropzone = document.getElementById(dropzoneId);
    const placeholder = document.getElementById(placeholderId);
    const selected = document.getElementById(selectedId);
    const fileName = document.getElementById(nameId);
    const fileSize = document.getElementById(sizeId);
    if (!input || !dropzone) return;

    const showFile = file => {
      if (!file) return;
      const ext = `.${file.name.split('.').pop().toLowerCase()}`;
      const maxBytes = 15 * 1024 * 1024;
      if (file.size > maxBytes) {
        alert('File is too large. Maximum allowed size is 15 MB.');
        input.value = '';
        return;
      }
      if (!acceptedExtensions.includes(ext)) {
        alert(`Invalid file type. Allowed: ${acceptedExtensions.join(', ')}`);
        input.value = '';
        return;
      }
      fileName.innerText = file.name;
      fileSize.innerText = formatFileSize(file.size);
      placeholder.classList.add('hidden');
      selected.classList.remove('hidden');
    };

    input.addEventListener('change', () => showFile(input.files[0]));

    ['dragenter', 'dragover'].forEach(eventName => {
      dropzone.addEventListener(eventName, e => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.add('ring-2', 'ring-amet-navy/20', 'bg-slate-50');
      });
    });

    ['dragleave', 'drop'].forEach(eventName => {
      dropzone.addEventListener(eventName, e => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.remove('ring-2', 'ring-amet-navy/20', 'bg-slate-50');
      });
    });

    dropzone.addEventListener('drop', e => {
      const file = e.dataTransfer.files && e.dataTransfer.files[0];
      if (!file) return;
      try {
        const transfer = new DataTransfer();
        transfer.items.add(file);
        input.files = transfer.files;
      } catch (_) {
        // Older browsers may not allow assigning FileList; the visible state still updates.
      }
      showFile(file);
    });
  };

  setupDropzone(
    'abstractFile', 'abstractDropzone', 'abstractPlaceholder', 'abstractSelectedFile',
    'abstractFileName', 'abstractFileSize', ['.pdf', '.doc', '.docx']
  );
  setupDropzone(
    'paymentProof', 'paymentDropzone', 'paymentPlaceholder', 'paymentSelectedFile',
    'paymentFileName', 'paymentFileSize', ['.jpg', '.jpeg', '.png', '.pdf', '.webp']
  );
}

window.clearAbstractFile = function (e) {
  if (e) e.stopPropagation();
  const input = document.getElementById('abstractFile');
  if (input) input.value = '';
  document.getElementById('abstractPlaceholder').classList.remove('hidden');
  document.getElementById('abstractSelectedFile').classList.add('hidden');
};

window.clearPaymentFile = function (e) {
  if (e) e.stopPropagation();
  const input = document.getElementById('paymentProof');
  if (input) input.value = '';
  document.getElementById('paymentPlaceholder').classList.remove('hidden');
  document.getElementById('paymentSelectedFile').classList.add('hidden');
};

function formatFileSize(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

/* -------------------------------------------------------------------------
   5. REGISTRATION SUBMISSION & RECEIPT CREATION
-------------------------------------------------------------------------- */
async function handleFormSubmit(e) {
  e.preventDefault();

  const form = document.getElementById('conferenceRegistrationForm');
  const submitBtn = document.getElementById('submitBtn');
  const submitBtnText = document.getElementById('submitBtnText');

  // Validate form
  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }

  const formData = new FormData(form);
  // Convert the institution dropdown + conditional text field into the single
  // `institution` value expected by the existing backend and database.
  const institutionChoice = formData.get('institutionChoice');
  const institutionOther = String(formData.get('institutionOther') || '').trim();
  const institutionValue = institutionChoice === 'Others' ? institutionOther : institutionChoice;
  formData.delete('institutionChoice');
  formData.delete('institutionOther');
  formData.set('institution', institutionValue || '');

  if (!institutionValue) {
    alert('Please enter your institution name.');
    document.getElementById('institutionOther').focus();
    return;
  }

  // Disable button & show spinner
  submitBtn.disabled = true;
  submitBtnText.innerHTML = '<span class="inline-flex items-center gap-2">Submitting Registration...</span>';

  try {
    const res = await fetch('/api/register', {
      method: 'POST',
      body: formData
    });

    const result = await res.json();

    if (!res.ok) {
      throw new Error(result.error || 'Registration failed. Please check your details.');
    }

    // Trigger celebration confetti!
    if (window.confetti) {
      window.confetti({
        particleCount: 120,
        spread: 80,
        origin: { y: 0.6 }
      });
    }

    // Populate Receipt Details
    const reg = result.data;
    document.getElementById('resRegId').innerText = reg.id;
    document.getElementById('resName').innerText = reg.participantName;
    document.getElementById('resDesignation').innerText = reg.designation;
    document.getElementById('resInstitution').innerText = `${reg.department}, ${reg.institution}`;
    document.getElementById('resContact').innerText = `${reg.email} • ${reg.mobile}`;
    document.getElementById('resAmount').innerText = `₹${parseInt(reg.registrationFee).toLocaleString('en-IN')}`;
    document.getElementById('resTransaction').innerText = reg.transactionNumber;

    const paperBadge = document.getElementById('resPaperBadge');
    if (reg.isPresentingPaper) {
      paperBadge.innerText = `Yes (${reg.thematicTrack || 'Paper Presenter'})`;
      paperBadge.className = 'inline-block px-2.5 py-0.5 rounded text-[11px] font-bold bg-blue-100 text-blue-800';
    } else {
      paperBadge.innerText = 'No (Attendee)';
      paperBadge.className = 'inline-block px-2.5 py-0.5 rounded text-[11px] font-bold bg-slate-200 text-slate-700';
    }

    // Receipt QR Code
    const receiptQrBox = document.getElementById('receiptQrCode');
    receiptQrBox.innerHTML = '';
    if (window.QRCode) {
      receiptQrInstance = new QRCode(receiptQrBox, {
        text: `VERIFIED-AMET-NCET-AIDS-2026:${reg.id}:${reg.participantName}:${reg.transactionNumber}`,
        width: 64,
        height: 64,
        colorDark: '#0B2545',
        colorLight: '#ffffff',
        correctLevel: QRCode.CorrectLevel.M
      });
    }

    // Open Success Modal
    document.getElementById('successModal').classList.remove('hidden');

    // Reset Form
    form.reset();
    clearAbstractFile();
    clearPaymentFile();
    document.querySelector('input[name="isPresentingPaper"][value="No"]').dispatchEvent(new Event('change'));
    document.querySelector('input[name="registrationCategory"][value="Faculty / Academician"]').dispatchEvent(new Event('change'));
    const defaultDesignation = document.querySelector('input[name="designation"][value="Student"]');
    defaultDesignation.checked = true;
    defaultDesignation.dispatchEvent(new Event('change'));
    document.querySelectorAll('input[name="thematicTrack"]').forEach(radio => { radio.checked = false; });
    document.getElementById('thematicTrackOtherContainer')?.classList.add('hidden');
    const trackOtherInput = document.getElementById('thematicTrackOther');
    if (trackOtherInput) { trackOtherInput.required = false; trackOtherInput.value = ''; }
    currentFee = 500;

  } catch (err) {
    alert(err.message || 'An error occurred during submission. Please try again.');
  } finally {
    submitBtn.disabled = false;
    submitBtnText.innerText = 'Submit Conference Registration';
  }
}

window.closeSuccessModal = function () {
  document.getElementById('successModal').classList.add('hidden');
};

window.printReceipt = function () {
  window.print();
};

/* -------------------------------------------------------------------------
   6. COMMITTEE / ORGANIZER ADMIN DASHBOARD
-------------------------------------------------------------------------- */
window.openAdminModal = function () {
  document.getElementById('adminModal').classList.remove('hidden');
  if (currentAdminKey) {
    loadAdminRegistrations();
  } else {
    document.getElementById('adminLoginScreen').classList.remove('hidden');
    document.getElementById('adminDashboardScreen').classList.add('hidden');
  }
};

window.closeAdminModal = function () {
  document.getElementById('adminModal').classList.add('hidden');
};

window.authenticateAdmin = async function () {
  const passcode = document.getElementById('adminPasscode').value.trim();
  const errorEl = document.getElementById('adminLoginError');

  try {
    const res = await fetch('/api/admin/registrations', {
      headers: { 'x-admin-key': passcode }
    });

    if (!res.ok) {
      errorEl.classList.remove('hidden');
      return;
    }

    errorEl.classList.add('hidden');
    currentAdminKey = passcode;
    document.getElementById('adminLoginScreen').classList.add('hidden');
    document.getElementById('adminDashboardScreen').classList.remove('hidden');

    const data = await res.json();
    allRegistrations = data.data || [];
    renderAdminDashboard(allRegistrations);
  } catch (err) {
    errorEl.classList.remove('hidden');
  }
};

async function loadAdminRegistrations() {
  try {
    const res = await fetch('/api/admin/registrations', {
      headers: { 'x-admin-key': currentAdminKey }
    });
    const result = await res.json();
    allRegistrations = result.data || [];
    renderAdminDashboard(allRegistrations);
  } catch (err) {
    console.error('Failed to load admin data:', err);
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

window.openProtectedFile = async function (type, filePath) {
  if (!currentAdminKey || !filePath) return;
  try {
    const filename = filePath.split('/').pop();
    const response = await fetch(`/api/admin/files/${encodeURIComponent(type)}/${encodeURIComponent(filename)}`, {
      headers: { 'x-admin-key': currentAdminKey }
    });
    if (!response.ok) throw new Error('Unable to open document.');
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (err) {
    alert(err.message || 'Unable to open document.');
  }
};

function renderAdminDashboard(data) {
  // Update Statistics Counters
  const total = data.length;
  const paperPres = data.filter(r => r.isPresentingPaper).length;
  const attendees = total - paperPres;

  document.getElementById('statTotalReg').innerText = total;
  document.getElementById('statPaperPres').innerText = paperPres;
  document.getElementById('statAttendees').innerText = attendees;

  const tbody = document.getElementById('adminTableBody');
  const emptyMsg = document.getElementById('adminEmptyMessage');
  tbody.innerHTML = '';

  if (data.length === 0) {
    emptyMsg.classList.remove('hidden');
    return;
  }
  emptyMsg.classList.add('hidden');

  data.forEach(r => {
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50 transition';

    const isVerified = r.paymentStatus === 'Verified';

    tr.innerHTML = `
      <td class="p-3">
        <div class="font-mono font-bold text-amet-blue">${escapeHtml(r.id)}</div>
        <div class="text-[10px] text-slate-400">${new Date(r.createdAt).toLocaleDateString('en-IN')}</div>
      </td>
      <td class="p-3">
        <div class="font-semibold text-slate-900">${escapeHtml(r.participantName)}</div>
        <div class="text-[10px] text-slate-500">${escapeHtml(r.email)} • ${escapeHtml(r.mobile)}</div>
        <div class="text-[10px] text-slate-400 truncate max-w-[180px]">${escapeHtml(r.institution)}</div>
      </td>
      <td class="p-3">
        <span class="inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700">
          ${escapeHtml(r.designation)}
        </span>
      </td>
      <td class="p-3">
        ${r.isPresentingPaper
        ? `<span class="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 mb-1">Paper: ${escapeHtml(r.thematicTrack || 'Yes')}</span>
               <div class="text-[11px] text-slate-700 truncate max-w-[200px]" title="${escapeHtml(r.paperTitle || '')}">${escapeHtml(r.paperTitle || 'Untitled')}</div>`
        : `<span class="inline-block px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600">Attendee Only</span>
               <button type="button" onclick="createPaperUpdateLink('${escapeHtml(r.id)}')" class="mt-2 block px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-[10px] font-semibold transition">Request Paper Details</button>`
      }
      </td>
      <td class="p-3">
        <div class="font-bold text-slate-800">₹${parseInt(r.registrationFee || 0).toLocaleString('en-IN')}</div>
        <div class="text-[10px] text-slate-500">${escapeHtml(r.paymentMode)}</div>
        <div class="font-mono text-[10px] text-slate-400 select-all">${escapeHtml(r.transactionNumber)}</div>
      </td>
      <td class="p-3">
        <div class="flex items-center gap-2">
          ${r.abstractFilePath
        ? `<button type="button" onclick="openProtectedFile('abstracts', '${escapeHtml(r.abstractFilePath)}')" class="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 flex items-center gap-1 text-[10px] font-semibold transition" title="View Abstract Document">
                   <i data-lucide="file-text" class="w-3.5 h-3.5"></i> Abstract
                 </button>`
        : ''
      }
          ${r.paymentProofPath
        ? `<button type="button" onclick="openProtectedFile('payments', '${escapeHtml(r.paymentProofPath)}')" class="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 flex items-center gap-1 text-[10px] font-semibold transition" title="View Payment Proof">
                   <i data-lucide="receipt" class="w-3.5 h-3.5"></i> Proof
                 </button>`
        : ''
      }
        </div>
      </td>
      <td class="p-3 text-right">
        <button onclick="toggleVerificationStatus('${escapeHtml(r.id)}', '${isVerified ? 'Pending Verification' : 'Verified'}')" class="px-2.5 py-1 rounded-lg text-[10px] font-bold transition shadow-sm ${isVerified
        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 hover:bg-amber-50 hover:text-amber-700'
        : 'bg-amber-100 text-amber-800 border border-amber-300 hover:bg-emerald-50 hover:text-emerald-700'
      }">
          ${isVerified ? '✓ Verified' : 'Verify Payment'}
        </button>
      </td>
    `;

    tbody.appendChild(tr);
  });

  if (window.lucide) {
    window.lucide.createIcons();
  }
}

window.filterRegistrations = function () {
  const query = document.getElementById('adminSearchInput').value.toLowerCase();
  const trackFilter = document.getElementById('adminTrackFilter').value;
  const statusFilter = document.getElementById('adminStatusFilter').value;

  const filtered = allRegistrations.filter(r => {
    const matchesSearch =
      r.id.toLowerCase().includes(query) ||
      r.participantName.toLowerCase().includes(query) ||
      r.email.toLowerCase().includes(query) ||
      r.institution.toLowerCase().includes(query) ||
      (r.paperTitle && r.paperTitle.toLowerCase().includes(query));

    const matchesTrack = !trackFilter || (r.thematicTrack && r.thematicTrack.includes(trackFilter));
    const matchesStatus = !statusFilter || (r.paymentStatus && r.paymentStatus.includes(statusFilter));

    return matchesSearch && matchesTrack && matchesStatus;
  });

  renderAdminDashboard(filtered);
};

window.createPaperUpdateLink = async function (id) {
  if (!currentAdminKey) return alert('Please log in to the Admin Portal first.');
  const confirmed = confirm(`Create a one-time paper details and abstract upload link for ${id}? The link will expire in 7 days.`);
  if (!confirmed) return;
  try {
    const res = await fetch(`/api/admin/registrations/${encodeURIComponent(id)}/paper-update-link`, {
      method: 'POST',
      headers: { 'x-admin-key': currentAdminKey }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unable to create the link.');
    prompt(`Copy this one-time link and send it privately to the student. It expires on ${new Date(data.expiresAt).toLocaleString('en-IN')}. The link can be used only once:`, `${window.location.origin}${data.updatePath}`);
  } catch (err) {
    alert(err.message || 'Unable to create the paper update link.');
  }
};

window.toggleVerificationStatus = async function (id, newStatus) {
  try {
    const res = await fetch(`/api/admin/registrations/${id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-key': currentAdminKey
      },
      body: JSON.stringify({ paymentStatus: newStatus })
    });

    if (res.ok) {
      loadAdminRegistrations();
    }
  } catch (err) {
    alert('Failed to update status.');
  }
};

window.exportCSV = async function () {
  if (!currentAdminKey) return;
  try {
    const res = await fetch('/api/admin/export', {
      headers: { 'x-admin-key': currentAdminKey }
    });
    if (!res.ok) throw new Error('Export failed. Please sign in again.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'AMET_NCET_AIDS_2027_Registrations.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  } catch (err) {
    alert(err.message || 'Failed to export registrations.');
  }
};

// Mobile navigation toggle
(function initMobileNavigation() {
  const menuButton = document.getElementById('mobileMenuButton');
  const mobileNavigation = document.getElementById('mobileNavigation');

  if (!menuButton || !mobileNavigation) return;

  const closeMenu = () => {
    mobileNavigation.classList.remove('is-open');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', 'Open navigation menu');
    menuButton.innerHTML = '<i data-lucide="menu" class="w-6 h-6"></i>';
    if (window.lucide) lucide.createIcons();
  };

  menuButton.addEventListener('click', () => {
    const isOpen = mobileNavigation.classList.toggle('is-open');
    menuButton.setAttribute('aria-expanded', String(isOpen));
    menuButton.setAttribute('aria-label', isOpen ? 'Close navigation menu' : 'Open navigation menu');
    menuButton.innerHTML = `<i data-lucide="${isOpen ? 'x' : 'menu'}" class="w-6 h-6"></i>`;
    if (window.lucide) lucide.createIcons();
  });

  mobileNavigation.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', closeMenu);
  });
})();

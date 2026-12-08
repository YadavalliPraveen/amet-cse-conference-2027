const express = require('express');
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';
const ADMIN_KEY = (process.env.ADMIN_KEY || (isProduction ? '' : 'ametcse2026')).trim();
const REGISTRATION_FEE = 500;
const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const SUPABASE_BUCKET = process.env.SUPABASE_BUCKET || 'ncet-aids-files';

if (!ADMIN_KEY) {
  throw new Error('ADMIN_KEY environment variable is required in production.');
}
if (isProduction && (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY)) {
  throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY environment variables are required in production.');
}

const supabaseHeaders = {
  apikey: SUPABASE_SERVICE_ROLE_KEY,
  Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`
};

async function supabaseRequest(endpoint, options = {}) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
  }

  const headers = {
    ...supabaseHeaders,
    ...(options.headers || {})
  };

  const response = await fetch(`${SUPABASE_URL}${endpoint}`, {
    ...options,
    headers
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!response.ok) {
    const message = data?.message || data?.error_description || data?.error || text || `Supabase request failed (${response.status})`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return data;
}

async function getRegistrations() {
  return supabaseRequest(
    `/rest/v1/ncet_aids_registrations?select=*&order=created_at.desc`,
    { headers: { Accept: 'application/json' } }
  );
}

function dbRowToRegistration(row) {
  return {
    id: row.registration_id,
    createdAt: row.created_at,
    participantName: row.participant_name,
    designation: row.designation,
    department: row.department,
    institution: row.institution,
    email: row.email,
    mobile: row.mobile,
    isPresentingPaper: row.is_presenting_paper,
    paperTitle: row.paper_title,
    thematicTrack: row.thematic_track,
    abstractFileName: row.abstract_file_name,
    abstractFilePath: row.abstract_file_path,
    abstractFileSize: row.abstract_file_size,
    numAuthors: row.num_authors,
    coAuthors: row.co_authors,
    registrationCategory: row.registration_category,
    registrationFee: String(row.registration_fee),
    paymentMode: row.payment_mode,
    transactionNumber: row.transaction_number,
    paymentProofName: row.payment_proof_name,
    paymentProofPath: row.payment_proof_path,
    paymentStatus: row.payment_status,
    paperStatus: row.paper_status
  };
}

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function validMobile(value) {
  return /^\d{10}$/.test(value);
}

function cleanText(value, maxLength = 500) {
  return String(value || '').trim().slice(0, maxLength);
}

function makeStoredFilename(fieldName, originalName) {
  const ext = path.extname(originalName || '').toLowerCase();
  const base = path.basename(originalName || 'file', ext)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 80) || 'file';
  return `${fieldName}-${Date.now()}-${Math.round(Math.random() * 1e9)}-${base}${ext}`;
}

async function uploadToSupabase(file, folder) {
  const filename = makeStoredFilename(folder === 'abstracts' ? 'abstractFile' : 'paymentProof', file.originalname);
  const storagePath = `${folder}/${filename}`;

  await supabaseRequest(
    `/storage/v1/object/${encodeURIComponent(SUPABASE_BUCKET)}/${storagePath}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': file.mimetype || 'application/octet-stream',
        'x-upsert': 'false'
      },
      body: file.buffer
    }
  );

  return {
    originalName: file.originalname,
    filename,
    storagePath,
    size: file.size,
    mimeType: file.mimetype || 'application/octet-stream'
  };
}

async function deleteFromSupabase(storagePath) {
  if (!storagePath) return;
  try {
    await supabaseRequest(
      `/storage/v1/object/${encodeURIComponent(SUPABASE_BUCKET)}/${storagePath}`,
      { method: 'DELETE' }
    );
  } catch (err) {
    console.error('Could not delete orphaned storage file:', storagePath, err.message);
  }
}

const adminFailures = new Map();
const ADMIN_FAILURE_WINDOW_MS = 10 * 60 * 1000;
const ADMIN_MAX_FAILURES = 10;

function requireAdmin(req, res, next) {
  const key = req.headers['x-admin-key'];
  const clientKey = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const previous = adminFailures.get(clientKey);

  if (previous && now - previous.startedAt < ADMIN_FAILURE_WINDOW_MS && previous.count >= ADMIN_MAX_FAILURES) {
    return res.status(429).json({ error: 'Too many failed admin authentication attempts. Please try again later.' });
  }

  if (!key || key !== ADMIN_KEY) {
    const record = previous && now - previous.startedAt < ADMIN_FAILURE_WINDOW_MS
      ? previous
      : { startedAt: now, count: 0 };
    record.count += 1;
    adminFailures.set(clientKey, record);
    return res.status(401).json({ error: 'Unauthorized access.' });
  }

  adminFailures.delete(clientKey);
  res.setHeader('Cache-Control', 'no-store');
  next();
}

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (file.fieldname === 'abstractFile') {
    if (['.pdf', '.doc', '.docx'].includes(ext)) return cb(null, true);
    return cb(new Error('Invalid abstract format. Only PDF, DOC, and DOCX files are allowed.'));
  }
  if (file.fieldname === 'paymentProof') {
    if (['.jpg', '.jpeg', '.png', '.pdf', '.webp'].includes(ext)) return cb(null, true);
    return cb(new Error('Invalid payment proof format. Allowed formats: JPG, PNG, WEBP, PDF.'));
  }
  return cb(null, false);
};

const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: {
    fileSize: 15 * 1024 * 1024,
    files: 2,
    fields: 40,
    fieldSize: 20 * 1024,
    fieldNameSize: 100,
    fieldNestingDepth: 5
  }
});

app.get('/api/health', async (req, res) => {
  try {
    await supabaseRequest('/rest/v1/ncet_aids_registrations?select=registration_id&limit=1', {
      headers: { Accept: 'application/json' }
    });
    res.json({ status: 'ok', database: 'supabase' });
  } catch (err) {
    console.error('Health check failed:', err.message);
    res.status(503).json({ status: 'error', database: 'unavailable' });
  }
});

app.post('/api/register', upload.fields([
  { name: 'abstractFile', maxCount: 1 },
  { name: 'paymentProof', maxCount: 1 }
]), async (req, res) => {
  let uploadedAbstractPath = null;
  let uploadedPaymentPath = null;

  try {
    const participantName = cleanText(req.body.participantName, 120);
    const designation = cleanText(req.body.designation, 80);
    const designationOther = cleanText(req.body.designationOther, 100);
    const department = cleanText(req.body.department, 150);
    const institution = cleanText(req.body.institution, 180);
    const email = cleanText(req.body.email, 160).toLowerCase();
    const mobile = cleanText(req.body.mobile, 20);
    const isPresentingPaper = req.body.isPresentingPaper === 'Yes';
    const paperTitle = cleanText(req.body.paperTitle, 300);
    const thematicTrack = cleanText(req.body.thematicTrack, 120);
    const thematicTrackOther = cleanText(req.body.thematicTrackOther, 120);
    const numAuthors = cleanText(req.body.numAuthors, 2) || '1';
    const coAuthors = cleanText(req.body.coAuthors, 1000);
    const registrationCategory = cleanText(req.body.registrationCategory, 80);
    const registrationCategoryOther = cleanText(req.body.registrationCategoryOther, 100);
    const paymentMode = cleanText(req.body.paymentMode, 60);
    const transactionNumber = cleanText(req.body.transactionNumber, 80);

    const allowedDesignations = ['Student', 'Research Scholar', 'Faculty / Academician', 'Industry Professional', 'Other'];
    const allowedTracks = [
      'Artificial Intelligence & Intelligent Computing',
      'Data Science & Emerging Technologies'
    ];
    const allowedCategories = ['Student', 'Research Scholar', 'Faculty / Academician', 'Industry Professional', 'Industry Delegate', 'Other'];
    const allowedPaymentModes = ['Bank Transfer'];

    if (!participantName || !designation || !department || !institution || !email || !mobile) {
      return res.status(400).json({ error: 'Please fill all mandatory Participant Details (Section A).' });
    }
    if (!allowedDesignations.includes(designation)) {
      return res.status(400).json({ error: 'Invalid designation/category selected.' });
    }
    if (designation === 'Other' && !designationOther) {
      return res.status(400).json({ error: 'Please specify your designation.' });
    }
    if (!validEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!validMobile(mobile)) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
    }

    if (isPresentingPaper) {
      if (!paperTitle || !thematicTrack) {
        return res.status(400).json({ error: 'Please provide Paper Title and Thematic Track.' });
      }
      if (!allowedTracks.includes(thematicTrack)) {
        return res.status(400).json({ error: 'Invalid thematic track selected.' });
      }
      if (thematicTrack === 'Other' && !thematicTrackOther) {
        return res.status(400).json({ error: 'Please specify your thematic track.' });
      }
      if (!/^\d{1,2}$/.test(numAuthors) || Number(numAuthors) < 1 || Number(numAuthors) > 10) {
        return res.status(400).json({ error: 'Number of authors must be between 1 and 10.' });
      }
    }

    if (!registrationCategory || !allowedCategories.includes(registrationCategory)) {
      return res.status(400).json({ error: 'Please select a valid registration category.' });
    }
    if (registrationCategory === 'Other' && !registrationCategoryOther) {
      return res.status(400).json({ error: 'Please specify your registration category.' });
    }
    if (!paymentMode || !allowedPaymentModes.includes(paymentMode)) {
      return res.status(400).json({
        error: 'Only Bank Transfer (NEFT / IMPS / RTGS) is accepted for this conference.'
      });
    }
    if (!transactionNumber || !/^[A-Za-z0-9][A-Za-z0-9 _./:-]{5,79}$/.test(transactionNumber)) {
      return res.status(400).json({ error: 'Please enter a valid transaction/reference number.' });
    }

    const abstractFile = req.files?.abstractFile?.[0] || null;
    const paymentProof = req.files?.paymentProof?.[0] || null;

    if (isPresentingPaper && !abstractFile) {
      return res.status(400).json({ error: 'Abstract file upload is mandatory for paper presenters.' });
    }
    if (!paymentProof) {
      return res.status(400).json({ error: 'Payment proof upload is mandatory.' });
    }

    const existing = await supabaseRequest(
      `/rest/v1/ncet_aids_registrations?transaction_number=eq.${encodeURIComponent(transactionNumber)}&select=registration_id&limit=1`,
      { headers: { Accept: 'application/json' } }
    );
    if (existing.length) {
      return res.status(409).json({
        error: 'This transaction/reference number has already been submitted. Please verify the payment reference and try again.'
      });
    }

    if (abstractFile) {
      const uploaded = await uploadToSupabase(abstractFile, 'abstracts');
      uploadedAbstractPath = uploaded.storagePath;
    }

    const uploadedPayment = await uploadToSupabase(paymentProof, 'payments');
    uploadedPaymentPath = uploadedPayment.storagePath;

    const row = {
      participant_name: participantName,
      designation: designation === 'Other' ? `Other: ${designationOther}` : designation,
      department,
      institution,
      email,
      mobile,
      is_presenting_paper: isPresentingPaper,
      paper_title: isPresentingPaper ? paperTitle : null,
      thematic_track: isPresentingPaper
        ? (thematicTrack)
        : null,
      abstract_file_name: abstractFile?.originalname || null,
      abstract_file_path: uploadedAbstractPath ? `/uploads/abstracts/${path.basename(uploadedAbstractPath)}` : null,
      abstract_file_size: abstractFile?.size || null,
      num_authors: isPresentingPaper ? numAuthors : null,
      co_authors: isPresentingPaper ? coAuthors : null,
      registration_category: registrationCategory === 'Other'
        ? `Other: ${registrationCategoryOther}`
        : registrationCategory,
      registration_fee: REGISTRATION_FEE,
      payment_mode: 'Bank Transfer',
      transaction_number: transactionNumber,
      payment_proof_name: paymentProof.originalname,
      payment_proof_path: `/uploads/payments/${path.basename(uploadedPaymentPath)}`,
      payment_status: 'Pending Verification',
      paper_status: isPresentingPaper ? 'Under Review' : 'N/A'
    };

    let inserted;
    try {
      inserted = await supabaseRequest('/rest/v1/ncet_aids_registrations?select=*', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Prefer: 'return=representation'
        },
        body: JSON.stringify(row)
      });
    } catch (err) {
      if (err.status === 409) {
        return res.status(409).json({
          error: 'This transaction/reference number has already been submitted. Please verify the payment reference and try again.'
        });
      }
      throw err;
    }

    const registration = dbRowToRegistration(inserted[0]);

    return res.status(201).json({
      success: true,
      registrationId: registration.id,
      message: 'Thank you for registering for the National Conference on Emerging Trends in Artificial Intelligence, Data Science and Intelligent Computing (NCET-AIDS 2027). Your registration details and submitted documents have been received successfully. Further communication will be sent to your registered email ID.',
      data: registration
    });
  } catch (err) {
    console.error('Registration error:', err);
    await deleteFromSupabase(uploadedAbstractPath);
    await deleteFromSupabase(uploadedPaymentPath);
    return res.status(500).json({ error: 'Server error occurred during registration. Please try again.' });
  }
});

app.get('/api/stats', async (req, res) => {
  try {
    const registrations = await getRegistrations();
    const trackDistribution = {};
    registrations.forEach(r => {
      if (r.thematic_track) {
        const key = r.thematic_track.split('–')[0].trim();
        trackDistribution[key] = (trackDistribution[key] || 0) + 1;
      }
    });

    const total = registrations.length;
    const paperPresenters = registrations.filter(r => r.is_presenting_paper).length;
    res.json({
      totalRegistrations: total,
      paperPresenters,
      attendeesOnly: total - paperPresenters,
      trackDistribution
    });
  } catch (err) {
    console.error('Stats error:', err.message);
    res.status(500).json({ error: 'Unable to load registration statistics.' });
  }
});

app.get('/api/admin/files/:type/:filename', requireAdmin, async (req, res) => {
  const allowedTypes = new Set(['abstracts', 'payments']);
  if (!allowedTypes.has(req.params.type)) {
    return res.status(404).json({ error: 'File not found.' });
  }

  const filename = path.basename(req.params.filename);
  if (filename !== req.params.filename) {
    return res.status(404).json({ error: 'File not found.' });
  }

  try {
    const rows = await supabaseRequest(
      `/rest/v1/ncet_aids_registrations?select=abstract_file_path,payment_proof_path&${req.params.type === 'abstracts' ? 'abstract_file_path' : 'payment_proof_path'}=like.${encodeURIComponent('%/' + filename)}&limit=1`,
      { headers: { Accept: 'application/json' } }
    );

    if (!rows.length) return res.status(404).json({ error: 'File not found.' });

    const dbPath = req.params.type === 'abstracts' ? rows[0].abstract_file_path : rows[0].payment_proof_path;
    if (!dbPath) return res.status(404).json({ error: 'File not found.' });

    const storagePath = `${req.params.type}/${filename}`;
    const response = await fetch(`${SUPABASE_URL}/storage/v1/object/authenticated/${encodeURIComponent(SUPABASE_BUCKET)}/${storagePath}`, {
      headers: supabaseHeaders
    });

    if (!response.ok) return res.status(404).json({ error: 'File not found.' });

    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Type', response.headers.get('content-type') || 'application/octet-stream');
    const contentDisposition = response.headers.get('content-disposition');
    if (contentDisposition) res.setHeader('Content-Disposition', contentDisposition);
    const arrayBuffer = await response.arrayBuffer();
    res.send(Buffer.from(arrayBuffer));
  } catch (err) {
    console.error('File access error:', err.message);
    res.status(500).json({ error: 'Unable to open document.' });
  }
});

app.get('/api/admin/registrations', requireAdmin, async (req, res) => {
  try {
    const rows = await getRegistrations();
    const data = rows.map(dbRowToRegistration);
    res.json({ success: true, count: data.length, data });
  } catch (err) {
    console.error('Admin registration load error:', err.message);
    res.status(500).json({ error: 'Unable to load registrations.' });
  }
});

app.patch('/api/admin/registrations/:id/status', requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { paymentStatus, paperStatus } = req.body || {};

  const allowedPaymentStatuses = ['Pending Verification', 'Verified'];
  const allowedPaperStatuses = ['Under Review', 'Accepted', 'Rejected', 'N/A'];

  if (paymentStatus !== undefined && !allowedPaymentStatuses.includes(paymentStatus)) {
    return res.status(400).json({ error: 'Invalid payment status.' });
  }
  if (paperStatus !== undefined && !allowedPaperStatuses.includes(paperStatus)) {
    return res.status(400).json({ error: 'Invalid paper status.' });
  }

  const updates = {};
  if (paymentStatus !== undefined) updates.payment_status = paymentStatus;
  if (paperStatus !== undefined) updates.paper_status = paperStatus;

  if (!Object.keys(updates).length) {
    return res.status(400).json({ error: 'No status change was supplied.' });
  }

  try {
    const updated = await supabaseRequest(
      `/rest/v1/ncet_aids_registrations?registration_id=eq.${encodeURIComponent(id)}&select=*`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Prefer: 'return=representation'
        },
        body: JSON.stringify(updates)
      }
    );

    if (!updated.length) return res.status(404).json({ error: 'Registration not found.' });
    res.json({ success: true, data: dbRowToRegistration(updated[0]) });
  } catch (err) {
    console.error('Status update error:', err.message);
    res.status(500).json({ error: 'Unable to update registration status.' });
  }
});


// Admin creates a one-time, expiring link so an attendee can submit paper details
// without creating a duplicate registration or changing payment information.
app.post('/api/admin/registrations/:id/paper-update-link', requireAdmin, async (req, res) => {
  const id = String(req.params.id || '').trim();
  try {
    const existing = await supabaseRequest(
      `/rest/v1/ncet_aids_registrations?registration_id=eq.${encodeURIComponent(id)}&select=registration_id,is_presenting_paper&limit=1`,
      { headers: { Accept: 'application/json' } }
    );
    if (!existing.length) return res.status(404).json({ error: 'Registration not found.' });

    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const updated = await supabaseRequest(
      `/rest/v1/ncet_aids_registrations?registration_id=eq.${encodeURIComponent(id)}&select=registration_id`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({ paper_update_token_hash: tokenHash, paper_update_token_expires_at: expiresAt })
      }
    );
    if (!updated.length) return res.status(404).json({ error: 'Registration not found.' });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, registrationId: id, expiresAt, updatePath: `/paper-update.html?token=${token}` });
  } catch (err) {
    console.error('Paper update link error:', err.message);
    res.status(500).json({ error: 'Unable to create paper update link. Check that the database migration has been applied.' });
  }
});

app.get('/api/paper-update/:token', async (req, res) => {
  const token = String(req.params.token || '');
  if (!/^[a-f0-9]{64}$/.test(token)) return res.status(400).json({ error: 'Invalid or expired update link.' });
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  try {
    const rows = await supabaseRequest(
      `/rest/v1/ncet_aids_registrations?paper_update_token_hash=eq.${tokenHash}&paper_update_token_expires_at=gt.${encodeURIComponent(new Date().toISOString())}&select=registration_id,participant_name,paper_title,thematic_track&limit=1`,
      { headers: { Accept: 'application/json' } }
    );
    if (!rows.length) return res.status(404).json({ error: 'This update link is invalid, expired, or already used. Please contact the conference committee.' });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, registrationId: rows[0].registration_id, participantName: rows[0].participant_name, paperTitle: rows[0].paper_title || '', thematicTrack: rows[0].thematic_track || '' });
  } catch (err) {
    console.error('Paper update lookup error:', err.message);
    res.status(500).json({ error: 'Unable to validate update link.' });
  }
});

app.post('/api/paper-update/:token', upload.fields([{ name: 'abstractFile', maxCount: 1 }]), async (req, res) => {
  let uploadedAbstractPath = null;
  const token = String(req.params.token || '');
  if (!/^[a-f0-9]{64}$/.test(token)) return res.status(400).json({ error: 'Invalid or expired update link.' });
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const paperTitle = cleanText(req.body.paperTitle, 300);
  const thematicTrack = cleanText(req.body.thematicTrack, 120);
  const thematicTrackOther = cleanText(req.body.thematicTrackOther, 120);
  const numAuthors = cleanText(req.body.numAuthors, 2) || '1';
  const coAuthors = cleanText(req.body.coAuthors, 1000);
    const allowedTracks = [
      'Artificial Intelligence & Intelligent Computing',
      'Data Science & Emerging Technologies'
    ];
  const abstractFile = req.files?.abstractFile?.[0] || null;
  if (!paperTitle || !thematicTrack || !allowedTracks.includes(thematicTrack)) return res.status(400).json({ error: 'Please enter a paper title and select a valid thematic track.' });
  
  if (!/^\d{1,2}$/.test(numAuthors) || Number(numAuthors) < 1 || Number(numAuthors) > 10) return res.status(400).json({ error: 'Number of authors must be between 1 and 10.' });
  if (!abstractFile) return res.status(400).json({ error: 'Please upload your abstract file (PDF, DOC, or DOCX).' });

  try {
    const existing = await supabaseRequest(
      `/rest/v1/ncet_aids_registrations?paper_update_token_hash=eq.${tokenHash}&paper_update_token_expires_at=gt.${encodeURIComponent(new Date().toISOString())}&select=registration_id&limit=1`,
      { headers: { Accept: 'application/json' } }
    );
    if (!existing.length) return res.status(404).json({ error: 'This update link is invalid, expired, or already used. Please contact the conference committee.' });

    const uploaded = await uploadToSupabase(abstractFile, 'abstracts');
    uploadedAbstractPath = uploaded.storagePath;
    const patched = await supabaseRequest(
      `/rest/v1/ncet_aids_registrations?paper_update_token_hash=eq.${tokenHash}&paper_update_token_expires_at=gt.${encodeURIComponent(new Date().toISOString())}&select=registration_id`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({
          is_presenting_paper: true,
          paper_title: paperTitle,
          thematic_track: thematicTrack,
          abstract_file_name: abstractFile.originalname,
          abstract_file_path: `/uploads/abstracts/${path.basename(uploadedAbstractPath)}`,
          abstract_file_size: abstractFile.size,
          num_authors: numAuthors,
          co_authors: coAuthors || null,
          paper_status: 'Under Review',
          paper_update_token_hash: null,
          paper_update_token_expires_at: null
        })
      }
    );
    if (!patched.length) {
      await deleteFromSupabase(uploadedAbstractPath);
      return res.status(409).json({ error: 'This update link has already been used or expired. Please contact the committee.' });
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, registrationId: patched[0].registration_id, message: 'Paper details and abstract submitted successfully. Your existing registration and payment details remain unchanged.' });
  } catch (err) {
    await deleteFromSupabase(uploadedAbstractPath);
    console.error('Paper update submission error:', err.message);
    res.status(500).json({ error: 'Unable to save paper details. Please contact the conference committee.' });
  }
});

app.get('/api/admin/export', requireAdmin, async (req, res) => {
  try {
    const registrations = (await getRegistrations()).map(dbRowToRegistration);
    const headers = [
      'Registration ID', 'Registration Date', 'Participant Name', 'Designation/Category',
      'Department', 'Institution/Organization', 'Email ID', 'Mobile Number', 'Presenting Paper?',
      'Paper Title', 'Thematic Track', 'Authors Count', 'Co-Authors', 'Abstract File',
      'Registration Category', 'Fee (INR)', 'Payment Mode', 'Transaction/Reference Number',
      'Payment Proof File', 'Payment Status', 'Paper Review Status'
    ];

    const escapeCSV = val => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const excelText = val => {
      const text = String(val ?? '');
      return /^\d+$/.test(text) ? `'${text}` : text;
    };

    const rows = registrations.map(r => [
      escapeCSV(r.id),
      escapeCSV(new Date(r.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })),
      escapeCSV(r.participantName), escapeCSV(r.designation), escapeCSV(r.department),
      escapeCSV(r.institution), escapeCSV(r.email), escapeCSV(excelText(r.mobile)),
      escapeCSV(r.isPresentingPaper ? 'Yes' : 'No'), escapeCSV(r.paperTitle || 'N/A'),
      escapeCSV(r.thematicTrack || 'N/A'), escapeCSV(r.numAuthors || 'N/A'), escapeCSV(r.coAuthors || 'N/A'),
      escapeCSV(r.abstractFileName || 'N/A'),
      escapeCSV(r.registrationCategory), escapeCSV(r.registrationFee), escapeCSV(r.paymentMode),
      escapeCSV(excelText(r.transactionNumber)),
      escapeCSV(r.paymentProofName || 'N/A'),
      escapeCSV(r.paymentStatus), escapeCSV(r.paperStatus)
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(row => row.join(','))].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="AMET_NCET_AIDS_2027_Registrations.csv"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(csvContent);
  } catch (err) {
    console.error('Export error:', err.message);
    res.status(500).json({ error: 'Unable to export registrations.' });
  }
});

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Uploaded file is too large. Maximum allowed size is 15 MB.' });
    }
    return res.status(400).json({ error: `Upload error: ${err.message}` });
  }
  if (err) {
    return res.status(400).json({ error: err.message || 'Invalid request.' });
  }
  next();
});

app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log('================================================================');
  console.log(`AMET NCET-AIDS 2027 Conference Portal is running!`);
  console.log(`Listening on port ${PORT}`);
  if (!isProduction) console.log('Development admin passcode is enabled. Set ADMIN_KEY before deployment.');
  console.log('================================================================');
});

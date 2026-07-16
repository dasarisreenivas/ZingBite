import { useState, useEffect, useContext } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { AuthContext } from '../context/AuthContext';
import { useModal } from '../context/ModalContext';
import {
  normalizeMobile,
  validateCareerApplication
} from '../utils/applicationValidation';
import {
  Send,
  CheckCircle,
  FileText,
  User,
  Mail,
  Phone,
  ChevronLeft,
  ChevronRight,
  Loader,
  AlertCircle,
  Lock,
  KeyRound,
  Briefcase,
  MapPin
} from 'lucide-react';

const JobApply = () => {
  const { jobId } = useParams();
  const navigate = useNavigate();
  const { showAlert } = useModal();
  const { user } = useContext(AuthContext);

  const [job, setJob] = useState(null);
  const [loadingJob, setLoadingJob] = useState(true);
  const [step, setStep] = useState(1); // 1. Contact, 2. Resume, 3. OTP Verification

  // Form details
  const [applyForm, setApplyForm] = useState({
    name: user?.username || user?.userName || '',
    email: user?.email || '',
    phone: '',
    resumeFile: null
  });

  // OTP details
  const [otpValue, setOtpValue] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState('1234');
  const [otpError, setOtpError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // Field status
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});

  // Sync user details
  useEffect(() => {
    if (user) {
      setApplyForm(prev => ({
        ...prev,
        email: prev.email || user.email || '',
        name: prev.name || user.username || user.userName || '',
        phone: prev.phone || String(user.phoneNumber || user.mobile || '')
      }));
    }
  }, [user]);

  // Load Job details
  useEffect(() => {
    const fetchJob = async () => {
      try {
        const res = await axios.get('/api/careers?action=jobs');
        const selectedJob = res.data.find(j => String(j.id) === String(jobId));
        if (selectedJob) {
          setJob(selectedJob);
          // Redirect if job is closed
          if (selectedJob.closed) {
            showAlert('Applications for this job are closed.', 'warning');
            navigate('/careers');
          }
        }
      } catch (err) {
        console.error("Failed to load job details:", err);
      } finally {
        setLoadingJob(false);
      }
    };
    fetchJob();
  }, [jobId, navigate, showAlert]);

  const validateField = (name, value) => {
    let error = '';
    switch (name) {
      case 'name':
        if (!value.trim()) error = 'Full name is required.';
        break;
      case 'email':
        if (!value.trim()) error = 'Email is required.';
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) error = 'Invalid email address format.';
        break;
      case 'phone':
        if (!value.trim()) error = 'Mobile number is required.';
        else if (!/^\d{10}$/.test(value)) error = 'Mobile number must be exactly 10 digits.';
        break;
      case 'resumeFile':
        if (!value) error = 'Resume file is required.';
        else if (value.size > 5 * 1024 * 1024) error = 'Resume file size must be under 5 MB.';
        else if (!/\.(pdf|doc|docx)$/i.test(value.name)) error = 'Only PDF, DOC, or DOCX formats are accepted.';
        break;
      default:
        break;
    }
    return error;
  };

  const handleBlur = (e) => {
    const { name, value } = e.target;
    setTouched(prev => ({ ...prev, [name]: true }));
    setErrors(prev => ({ ...prev, [name]: validateField(name, value) }));
  };

  const handleChange = (name, value) => {
    let val = value;
    if (name === 'phone') val = normalizeMobile(value);
    setApplyForm(prev => ({ ...prev, [name]: val }));
    if (touched[name]) {
      setErrors(prev => ({ ...prev, [name]: validateField(name, val) }));
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    setApplyForm(prev => ({ ...prev, resumeFile: file }));
    setTouched(prev => ({ ...prev, resumeFile: true }));
    setErrors(prev => ({ ...prev, resumeFile: validateField('resumeFile', file) }));
  };

  const getInputClass = (name) => {
    if (!touched[name]) return 'apply-input';
    return errors[name] ? 'apply-input error' : 'apply-input valid';
  };

  const isStepValid = () => {
    if (step === 1) {
      return (
        applyForm.name.trim().length > 0 &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(applyForm.email) &&
        /^\d{10}$/.test(applyForm.phone)
      );
    }
    if (step === 2) {
      return (
        applyForm.resumeFile !== null &&
        applyForm.resumeFile.size <= 5 * 1024 * 1024 &&
        /\.(pdf|doc|docx)$/i.test(applyForm.resumeFile.name)
      );
    }
    return true;
  };

  const handleNext = () => {
    let fields = [];
    if (step === 1) fields = ['name', 'email', 'phone'];
    if (step === 2) fields = ['resumeFile'];

    const nextTouched = { ...touched };
    const nextErrors = { ...errors };

    fields.forEach(f => {
      nextTouched[f] = true;
      nextErrors[f] = validateField(f, applyForm[f]);
    });

    setTouched(nextTouched);
    setErrors(nextErrors);

    const hasErrors = fields.some(f => nextErrors[f]);
    if (!hasErrors) {
      if (step === 2) {
        // Trigger OTP generation and move to step 3
        const code = String(Math.floor(1000 + Math.random() * 9000));
        setGeneratedOtp(code);
        setOtpValue('');
        setOtpError('');
      }
      setStep(prev => prev + 1);
    } else {
      showAlert('Please correct any input errors before proceeding.', 'warning');
    }
  };

  const handleBack = () => setStep(prev => prev - 1);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (otpValue !== generatedOtp) {
      setOtpError('Invalid OTP code. Please enter the correct code shown below.');
      return;
    }

    setSubmitting(true);
    setOtpError('');
    try {
      const formData = new FormData();
      formData.append('jobId', jobId);
      formData.append('name', applyForm.name);
      formData.append('email', applyForm.email);
      formData.append('phone', applyForm.phone);
      formData.append('resume', applyForm.resumeFile);

      await axios.post('/api/careers', formData);
      setSubmitted(true);
      showAlert('Application submitted successfully!', 'success');
    } catch (err) {
      showAlert(err.response?.data?.error || 'Failed to submit application. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingJob) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '400px' }}>
        <Loader size={36} style={{ animation: 'spin 1.5s linear infinite', color: 'var(--brand-red)' }} />
      </div>
    );
  }

  if (!job) {
    return (
      <div style={{ maxWidth: '600px', margin: '80px auto', textAlign: 'center', fontFamily: "'Outfit', sans-serif" }}>
        <AlertCircle size={48} style={{ color: 'var(--brand-red)', marginBottom: '16px' }} />
        <h2>Position Not Found</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
          The job application link you visited seems to be inactive or invalid.
        </p>
        <button className="apply-btn next" style={{ padding: '12px 24px', background: 'var(--brand-red)', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer' }} onClick={() => navigate('/careers')}>
          Back to Career Portal
        </button>
      </div>
    );
  }

  return (
    <>
      <style>{`
        .apply-container {
          max-width: 760px;
          margin: 40px auto 80px;
          padding: 0 20px;
          font-family: 'Outfit', sans-serif;
        }

        .job-brief-card {
          background: linear-gradient(135deg, #1a1617 0%, #100d0e 100%);
          border: 1px solid var(--card-border, rgba(255, 255, 255, 0.08));
          border-radius: 12px;
          padding: 24px 30px;
          margin-bottom: 30px;
          box-shadow: 0 10px 25px rgba(0, 0, 0, 0.2);
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 16px;
        }

        .job-brief-title h1 {
          font-size: 1.6rem;
          font-weight: 800;
          color: white;
          margin: 0 0 6px 0;
        }

        .job-brief-meta {
          display: flex;
          align-items: center;
          gap: 12px;
          color: var(--text-muted, #7d7376);
          font-size: 0.85rem;
          font-weight: 600;
        }

        .job-brief-meta span {
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }

        .job-id-badge {
          background: rgba(247, 55, 79, 0.1);
          color: var(--brand-red, #f7374f);
          padding: 4px 10px;
          border-radius: 99px;
          font-size: 0.75rem;
          font-weight: 800;
        }

        .apply-card {
          background: var(--surface-card, #1d1819);
          border: 1px solid var(--card-border, rgba(255, 255, 255, 0.08));
          border-radius: 16px;
          box-shadow: 0 20px 45px rgba(0, 0, 0, 0.25);
          overflow: hidden;
        }

        .apply-card-header {
          display: flex;
          justify-content: space-between;
          border-bottom: 1px solid var(--card-border, rgba(255, 255, 255, 0.08));
          padding: 24px 40px;
          background: rgba(0, 0, 0, 0.15);
        }

        .apply-card-body {
          padding: 40px;
        }

        .apply-card-actions {
          display: flex;
          justify-content: space-between;
          border-top: 1px solid var(--card-border, rgba(255, 255, 255, 0.08));
          padding: 24px 40px;
          background: rgba(0, 0, 0, 0.1);
        }

        .form-group {
          margin-bottom: 24px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .form-group label {
          font-size: 0.9rem;
          font-weight: 700;
          color: var(--text-primary, #f5f0f1);
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .apply-input {
          height: 48px;
          background: var(--bg-surface, rgba(0, 0, 0, 0.2));
          border: 1px solid var(--border-medium, rgba(255, 255, 255, 0.12));
          border-radius: 8px;
          padding: 0 16px;
          color: var(--text-primary, white);
          font-family: inherit;
          font-size: 0.95rem;
          outline: none;
          transition: all 0.25s ease;
        }

        .apply-input:focus {
          border-color: var(--brand-red, #f7374f);
          box-shadow: 0 0 0 3px rgba(247, 55, 79, 0.15);
        }

        .apply-input.error {
          border-color: var(--danger, #c82b43);
          background: rgba(200, 43, 67, 0.05);
        }

        .apply-input.valid {
          border-color: var(--success, #138a5b);
          background: rgba(19, 138, 91, 0.03);
        }

        .file-upload-box {
          border: 2px dashed var(--card-border, rgba(255, 255, 255, 0.15));
          border-radius: 8px;
          padding: 30px;
          text-align: center;
          cursor: pointer;
          background: rgba(0, 0, 0, 0.1);
          transition: all 0.25s ease;
        }

        .file-upload-box:hover {
          border-color: var(--brand-red, #f7374f);
          background: rgba(247, 55, 79, 0.02);
        }

        .file-upload-icon {
          color: var(--brand-red, #f7374f);
          margin-bottom: 12px;
        }

        .error-message {
          color: var(--danger, #c82b43);
          font-size: 0.8rem;
          font-weight: 600;
          display: flex;
          align-items: center;
          gap: 4px;
        }

        .field-hint {
          font-size: 0.76rem;
          color: var(--text-muted, #7d7376);
        }

        .otp-box {
          text-align: center;
          max-width: 380px;
          margin: 0 auto;
        }

        .otp-input {
          width: 180px;
          height: 52px;
          font-size: 1.5rem;
          letter-spacing: 6px;
          text-align: center;
          font-weight: 900;
          margin-top: 14px;
        }

        .demo-otp-badge {
          margin-top: 16px;
          padding: 10px;
          background: rgba(255, 255, 255, 0.04);
          border-radius: 8px;
          font-size: 0.8rem;
          color: var(--text-muted, #7d7376);
        }

        .apply-btn {
          height: 48px;
          padding: 0 24px;
          border-radius: 8px;
          font-weight: 700;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          transition: all 0.25s ease;
          font-family: inherit;
        }

        .apply-btn.back {
          background: transparent;
          border: 1px solid var(--card-border, rgba(255, 255, 255, 0.12));
          color: var(--text-secondary, #968b8e);
        }

        .apply-btn.back:hover {
          background: rgba(255, 255, 255, 0.05);
          color: white;
        }

        .apply-btn.next {
          background: var(--brand-red, #f7374f);
          color: white;
          border: none;
          margin-left: auto;
        }

        .apply-btn.next:hover {
          background: #df253d;
        }

        .apply-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .success-panel {
          text-align: center;
          padding: 60px 40px;
        }

        .success-icon-wrapper {
          width: 80px;
          height: 80px;
          border-radius: 50%;
          background: rgba(19, 138, 91, 0.1);
          color: var(--success, #138a5b);
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 24px;
          box-shadow: 0 0 30px rgba(19, 138, 91, 0.2);
        }

        .success-panel h2 {
          font-size: 2rem;
          font-weight: 800;
          color: white;
          margin-bottom: 12px;
        }

        .success-panel p {
          color: var(--text-secondary, #968b8e);
          max-width: 500px;
          margin: 0 auto 30px;
          line-height: 1.6;
        }
      `}</style>

      <div className="apply-container fade-in">
        <section className="job-brief-card">
          <div className="job-brief-title">
            <span className="job-id-badge">ID: {job.id}</span>
            <h1>{job.title}</h1>
            <div className="job-brief-meta">
              <span><Briefcase size={13} /> {job.department || 'Operations'}</span>
              <span><MapPin size={13} /> {job.location || 'HQ flexible'}</span>
            </div>
          </div>
        </section>

        {submitted ? (
          <div className="apply-card">
            <div className="success-panel">
              <div className="success-icon-wrapper"><CheckCircle size={40} /></div>
              <h2>Application Submitted!</h2>
              <p>
                Your application for <strong>{job.title}</strong> has been successfully submitted. 
                We have generated a tracking record which you can monitor inside your Career Portal dashboard.
              </p>
              <button className="apply-btn next" onClick={() => navigate('/careers')}>
                Go to Careers Dashboard
              </button>
            </div>
          </div>
        ) : (
          <div className="apply-card">
            <header className="apply-card-header">
              <div className={`step-indicator ${step === 1 ? 'active' : step > 1 ? 'completed' : ''}`}>
                <span className="step-num">{step > 1 ? '✓' : '1'}</span>
                <span>Contact Info</span>
              </div>
              <div className={`step-indicator ${step === 2 ? 'active' : step > 2 ? 'completed' : ''}`}>
                <span className="step-num">{step > 2 ? '✓' : '2'}</span>
                <span>Resume Upload</span>
              </div>
              <div className={`step-indicator ${step === 3 ? 'active' : ''}`}>
                <span className="step-num">3</span>
                <span>Credentials Verification</span>
              </div>
            </header>

            <form onSubmit={handleSubmit}>
              <div className="apply-card-body">
                {step === 1 && (
                  <div className="form-step-content fade-in">
                    <h2 style={{ fontSize: '1.4rem', fontWeight: 800, marginBottom: '24px', color: 'var(--text-primary)' }}>Contact Details</h2>
                    
                    <div className="form-group">
                      <label htmlFor="name"><User size={14} /> Full Name *</label>
                      <input
                        id="name"
                        name="name"
                        type="text"
                        className={getInputClass('name')}
                        placeholder="Enter full name"
                        value={applyForm.name}
                        onChange={e => handleChange('name', e.target.value)}
                        onBlur={handleBlur}
                        required
                      />
                      {touched.name && errors.name && (
                        <span className="error-message"><AlertCircle size={12} /> {errors.name}</span>
                      )}
                    </div>

                    <div className="form-group">
                      <label htmlFor="email"><Mail size={14} /> Email Address *</label>
                      <input
                        id="email"
                        name="email"
                        type="email"
                        className={getInputClass('email')}
                        placeholder="name@domain.com"
                        value={applyForm.email}
                        onChange={e => handleChange('email', e.target.value)}
                        onBlur={handleBlur}
                        required
                      />
                      {touched.email && errors.email && (
                        <span className="error-message"><AlertCircle size={12} /> {errors.email}</span>
                      )}
                    </div>

                    <div className="form-group">
                      <label htmlFor="phone"><Phone size={14} /> Mobile Number *</label>
                      <input
                        id="phone"
                        name="phone"
                        type="tel"
                        maxLength="10"
                        className={getInputClass('phone')}
                        placeholder="10-digit mobile number"
                        value={applyForm.phone}
                        onChange={e => handleChange('phone', e.target.value)}
                        onBlur={handleBlur}
                        required
                      />
                      <span className="field-hint">Used for recruiter contact updates.</span>
                      {touched.phone && errors.phone && (
                        <span className="error-message"><AlertCircle size={12} /> {errors.phone}</span>
                      )}
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <div className="form-step-content fade-in">
                    <h2 style={{ fontSize: '1.4rem', fontWeight: 800, marginBottom: '24px', color: 'var(--text-primary)' }}>Resume Document</h2>
                    
                    <div className="form-group">
                      <label htmlFor="resumeFile"><FileText size={14} /> Attach Resume *</label>
                      
                      <div className="file-upload-box" onClick={() => document.getElementById('resumeFile').click()}>
                        <div className="file-upload-icon"><FileText size={32} style={{ margin: '0 auto' }} /></div>
                        {applyForm.resumeFile ? (
                          <div style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{applyForm.resumeFile.name}</div>
                        ) : (
                          <div>
                            <strong style={{ color: 'var(--text-primary)' }}>Select or Drag Resume File</strong>
                            <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>PDF, DOC, or DOCX up to 5 MB</p>
                          </div>
                        )}
                      </div>
                      
                      <input
                        id="resumeFile"
                        name="resumeFile"
                        type="file"
                        accept=".pdf,.doc,.docx"
                        style={{ display: 'none' }}
                        onChange={handleFileChange}
                      />
                      {touched.resumeFile && errors.resumeFile && (
                        <span className="error-message"><AlertCircle size={12} /> {errors.resumeFile}</span>
                      )}
                    </div>
                  </div>
                )}

                {step === 3 && (
                  <div className="form-step-content fade-in">
                    <div className="otp-box">
                      <div className="success-icon-wrapper" style={{ background: 'rgba(247, 55, 79, 0.08)', color: 'var(--brand-red)' }}><Lock size={32} /></div>
                      <h2 style={{ fontSize: '1.4rem', fontWeight: 800, marginBottom: '8px', color: 'var(--text-primary)' }}>Verify Credentials</h2>
                      <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: '1.5' }}>
                        We have simulated dispatching a 4-digit verification code to <strong>{applyForm.email}</strong> and <strong>{applyForm.phone}</strong>.
                      </p>

                      <input
                        type="text"
                        maxLength="4"
                        className="apply-input otp-input"
                        placeholder="0000"
                        value={otpValue}
                        onChange={e => setOtpValue(e.target.value)}
                        required
                      />

                      {otpError && <div className="error-message" style={{ justifyContent: 'center', marginTop: '8px' }}><AlertCircle size={12} /> {otpError}</div>}

                      <div className="demo-otp-badge">
                        DEMO OTP CODE: <strong style={{ color: 'var(--text-primary)' }}>{generatedOtp}</strong>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <footer className="apply-card-actions">
                {step > 1 ? (
                  <button type="button" className="apply-btn back" onClick={handleBack} disabled={submitting}>
                    <ChevronLeft size={16} /> Back
                  </button>
                ) : (
                  <button type="button" className="apply-btn back" onClick={() => navigate('/careers')}>
                    Cancel
                  </button>
                )}

                {step < 3 ? (
                  <button type="button" className="apply-btn next" onClick={handleNext} disabled={!isStepValid()}>
                    Next <ChevronRight size={16} />
                  </button>
                ) : (
                  <button type="submit" className="apply-btn next" style={{ background: 'var(--success, #138a5b)' }} disabled={submitting || otpValue.length < 4}>
                    {submitting ? 'Verifying...' : 'Verify & Submit'} <KeyRound size={16} />
                  </button>
                )}
              </footer>
            </form>
          </div>
        )}
      </div>
    </>
  );
};

export default JobApply;

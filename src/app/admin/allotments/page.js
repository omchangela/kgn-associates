'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { generateKgnCaseId } from '@/lib/kgnId';
import AdminSidebar from '@/components/admin/AdminSidebar';
import AdminHeader from '@/components/admin/AdminHeader';
import Footer from '@/components/footer/Footer';
import styles from '../reports/AdminReports.module.css';
import {
  Send,
  Users,
  FileText,
  Upload,
  Trash2,
  RefreshCw,
  ShieldCheck,
  CheckCircle,
  AlertCircle,
  ExternalLink,
  Download,
  Building2,
  Phone,
  MapPin,
  Pencil,
  X,
} from 'lucide-react';
import { ArchitecturalGridSvg } from '@/components/common/SvgDecorations';
import AdminPasswordModal from '@/components/admin/AdminPasswordModal';

export default function AdminAllotmentsPage() {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [employees, setEmployees] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notification, setNotification] = useState({ text: '', type: '' });

  const [form, setForm] = useState({
    employee_id: '',
    kgn_case_id: '',
    case_id: '',
    applicant_name: '',
    contact_number: '',
    bank_name: '',
    branch_name: '',
    property_address: '',
    notes: '',
  });
  const [attachments, setAttachments] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [existingAttachments, setExistingAttachments] = useState([]);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [manualStatusRowId, setManualStatusRowId] = useState(null);
  const [manualStatusText, setManualStatusText] = useState('');
  const [updatingStatusId, setUpdatingStatusId] = useState(null);

  const autoKgnCaseId = form.kgn_case_id || generateKgnCaseId((assignments?.length || 0) + 1);

  const handleFilesSelected = (fileList) => {
    if (!fileList || fileList.length === 0) return;
    const added = Array.from(fileList).map((f, idx) => ({
      id: `att_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      file: f,
      title: f.name.replace(/\.[^.]+$/, ''),
    }));
    setAttachments((prev) => [...prev, ...added]);
  };

  const updateAttachmentTitle = (id, title) => {
    setAttachments((prev) => prev.map((a) => (a.id === id ? { ...a, title } : a)));
  };

  const removeAttachment = (id) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const showNotification = (text, type = 'success') => {
    setNotification({ text, type });
    setTimeout(() => setNotification({ text: '', type: '' }), 4000);
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const [usersRes, assignRes] = await Promise.all([
        fetch('/api/users'),
        fetch('/api/assignments'),
      ]);
      const usersData = await usersRes.json();
      const assignData = await assignRes.json();

      if (usersData?.users) {
        setEmployees(
          usersData.users.filter((u) => (u.role || 'valuer') !== 'admin' && u.status !== 'inactive')
        );
      }
      if (assignData?.assignments) {
        setAssignments(assignData.assignments);
      }
    } catch (err) {
      console.error('Failed to load allotment data:', err);
      showNotification('Failed to load data from server', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const getSelectedEmployeeName = () => {
    const empObj = employees.find((u) => (u.id || u._id) === form.employee_id);
    return empObj
      ? `${empObj.first_name || ''} ${empObj.last_name || ''}`.trim() || empObj.username
      : '';
  };

  const getEmployeePhone = (empId) => {
    const empObj = employees.find((u) => (u.id || u._id) === empId);
    return empObj?.phone_number || '';
  };

  const buildAutoCasePdf = (empName, overrideData = null) => {
    const d = overrideData || {
      kgn_case_id: autoKgnCaseId,
      case_id: form.case_id,
      applicant_name: form.applicant_name,
      contact_number: form.contact_number,
      bank_name: form.bank_name,
      branch_name: form.branch_name,
      property_address: form.property_address,
      notes: form.notes,
      employee_phone: getEmployeePhone(form.employee_id),
    };
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    // Blue & White header (matching KGN PDF theme)
    doc.setFillColor(21, 101, 192);
    doc.rect(0, 0, 210, 14, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('KGN Groups — Case Allotment & Inspection Order', 14, 9.2);

    doc.setTextColor(13, 71, 161);
    doc.setFontSize(10);
    doc.text(`Date: ${new Date().toLocaleDateString('en-IN')}`, 196, 22, { align: 'right' });

    autoTable(doc, {
      startY: 26,
      margin: { left: 14, right: 14 },
      tableWidth: 182,
      head: [['CASE ALLOTMENT DETAILS', 'INFORMATION']],
      body: [
        ['KGN Case ID (Ref)', d.kgn_case_id || autoKgnCaseId],
        ['Bank Case ID / Loan App ID', d.case_id || 'N/A'],
        ['Assigned Employee / Valuer', empName ? (d.employee_phone ? `${empName} (${d.employee_phone})` : empName) : 'N/A'],
        ['Applicant Name', d.applicant_name || 'N/A'],
        ['Contact Number', d.contact_number || 'N/A'],
        ['Bank / Institution Name', d.bank_name || 'N/A'],
        ['Branch Name', d.branch_name || 'N/A'],
        ['Property Address', d.property_address || 'N/A'],
        ['Admin Instructions / Notes', d.notes || 'Please inspect the property and submit the valuation report.'],
      ],
      theme: 'grid',
      headStyles: { fillColor: [21, 101, 192], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 9 },
      styles: { fontSize: 8.5, cellPadding: 3, textColor: [15, 23, 42], lineColor: [187, 222, 251] },
      columnStyles: { 0: { cellWidth: 62, fontStyle: 'bold', fillColor: [227, 242, 253] }, 1: { cellWidth: 120 } },
    });

    const blob = doc.output('blob');
    const safeCase = (d.case_id || d.applicant_name || 'case').replace(/[^a-zA-Z0-9_-]/g, '_');
    return new File([blob], `${safeCase}_allotment.pdf`, { type: 'application/pdf' });
  };

  const handleOpenRowAutoPdf = (a) => {
    const empPhone = a.employee_phone || getEmployeePhone(a.employee_id);
    const file = buildAutoCasePdf(a.employee_name || a.employee_id, {
      ...a,
      employee_phone: empPhone,
    });
    const url = URL.createObjectURL(file);
    window.open(url, '_blank');
  };

  const handleStartEdit = (a) => {
    setEditingId(a.id);
    setForm({
      employee_id: a.employee_id || '',
      kgn_case_id: a.kgn_case_id || '',
      case_id: a.case_id || '',
      applicant_name: a.applicant_name || '',
      contact_number: a.contact_number || '',
      bank_name: a.bank_name || '',
      branch_name: a.branch_name || '',
      property_address: a.property_address || '',
      notes: a.notes || '',
    });
    const savedList = Array.isArray(a.attachments) && a.attachments.length > 0
      ? a.attachments
      : (a.pdf_url ? [{ title: a.pdf_name || 'Document.pdf', file_name: a.pdf_name || 'Document.pdf', file_url: a.pdf_url }] : []);
    setExistingAttachments(savedList.map((att, idx) => ({ ...att, _editKey: `${a.id}_${idx}` })));
    setAttachments([]);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setExistingAttachments([]);
    setAttachments([]);
    setForm({
      employee_id: '',
      kgn_case_id: '',
      case_id: '',
      applicant_name: '',
      contact_number: '',
      bank_name: '',
      branch_name: '',
      property_address: '',
      notes: '',
    });
  };

  const handleOpenValuationForm = () => {
    const empName = getSelectedEmployeeName();
    const params = new URLSearchParams({
      admin: '1',
      kgn_case_id: autoKgnCaseId,
      ...(form.case_id ? { case_id: form.case_id } : {}),
      ...(form.applicant_name ? { applicant: form.applicant_name } : {}),
      ...(form.contact_number ? { contact: form.contact_number } : {}),
      ...(form.bank_name ? { bank: form.bank_name } : {}),
      ...(form.branch_name ? { branch: form.branch_name } : {}),
      ...(form.property_address ? { address: form.property_address } : {}),
      ...(empName ? { engineer: empName } : {}),
    });
    router.push(`/property-values?${params.toString()}`);
  };

  const handlePreviewAutoPdf = () => {
    const empName = getSelectedEmployeeName();
    const file = buildAutoCasePdf(empName);
    setAttachments((prev) => [
      ...prev,
      { id: `att_auto_${Date.now()}`, file, title: `Case Allotment (${autoKgnCaseId})` },
    ]);
    const url = URL.createObjectURL(file);
    window.open(url, '_blank');
    showNotification('Auto-generated Case PDF attached!', 'success');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.employee_id) {
      showNotification('Please select an employee.', 'error');
      return;
    }

    const empName = getSelectedEmployeeName();

    setSubmitting(true);
    try {
      const hasAutoAlready =
        attachments.some((item) => item.id?.startsWith('att_auto_')) ||
        existingAttachments.some((item) => /case allotment/i.test(item.title || ''));

      const filesToUpload = [
        ...attachments.map((item) => ({
          file: item.file,
          title: item.title || item.file.name,
        })),
        ...(!editingId && !hasAutoAlready
          ? [{
              file: buildAutoCasePdf(empName),
              title: `Case Allotment (${autoKgnCaseId})`,
            }]
          : []),
      ];

      const parseJsonSafe = async (res, fallbackMsg) => {
        const raw = await res.text();
        try {
          return JSON.parse(raw);
        } catch {
          if (res.status === 413 || /request entity too large/i.test(raw)) {
            throw new Error('File size exceeds server/domain upload limit (413 Request Entity Too Large). Please upload smaller files or increase client_max_body_size on your domain server.');
          }
          throw new Error(raw || fallbackMsg || `Server error (${res.status})`);
        }
      };

      const uploadedAttachments = [];
      for (const item of filesToUpload) {
        const upFd = new FormData();
        upFd.append('file', item.file);
        const upRes = await fetch('/api/upload', {
          method: 'POST',
          body: upFd,
        });
        const upData = await parseJsonSafe(upRes, `Failed to upload ${item.file.name}`);
        if (!upRes.ok || !upData.success) {
          throw new Error(upData.error || `Failed to upload ${item.file.name}`);
        }
        uploadedAttachments.push({
          title: (item.title || '').trim() || item.file.name.replace(/\.[^.]+$/, ''),
          file_name: item.file.name,
          file_url: upData.url || upData.dataUrl,
          mime_type: item.file.type || 'application/pdf',
        });
      }

      if (editingId) {
        const cleanedExisting = existingAttachments.map(({ _editKey, ...rest }) => rest);
        const mergedAttachments = [...cleanedExisting, ...uploadedAttachments];
        const res = await fetch('/api/assignments', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: editingId,
            action: 'edit',
            employee_id: form.employee_id,
            employee_name: empName,
            kgn_case_id: autoKgnCaseId,
            case_id: form.case_id,
            applicant_name: form.applicant_name,
            contact_number: form.contact_number,
            bank_name: form.bank_name,
            branch_name: form.branch_name,
            property_address: form.property_address,
            notes: form.notes,
            attachments: mergedAttachments,
            pdf_name: mergedAttachments[0]?.file_name || '',
            pdf_url: mergedAttachments[0]?.file_url || '',
          }),
        });
        const data = await parseJsonSafe(res, 'Failed to update case');
        if (!res.ok) throw new Error(data.error || 'Failed to update case');
        showNotification(`Case ${autoKgnCaseId} updated successfully!`, 'success');
        handleCancelEdit();
        fetchData();
        return;
      }

      const res = await fetch('/api/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employee_id: form.employee_id,
          employee_name: empName,
          kgn_case_id: autoKgnCaseId,
          case_id: form.case_id,
          applicant_name: form.applicant_name,
          contact_number: form.contact_number,
          bank_name: form.bank_name,
          branch_name: form.branch_name,
          property_address: form.property_address,
          notes: form.notes,
          attachments: uploadedAttachments,
          pdf_name: uploadedAttachments[0]?.file_name || '',
          pdf_url: uploadedAttachments[0]?.file_url || '',
        }),
      });
      const data = await parseJsonSafe(res, 'Failed to allot case');
      if (!res.ok) throw new Error(data.error || 'Failed to allot case');

      showNotification(`Case allotted to ${empName || 'employee'} successfully!`, 'success');
      setForm({
        employee_id: '',
        kgn_case_id: '',
        case_id: '',
        applicant_name: '',
        contact_number: '',
        bank_name: '',
        branch_name: '',
        property_address: '',
        notes: '',
      });
      setAttachments([]);
      fetchData();
    } catch (err) {
      showNotification(err.message || 'Failed to allot case', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateAssignmentStatus = async (assignmentId, nextStatus) => {
    const clean = (nextStatus || '').trim();
    if (!clean) return;
    setUpdatingStatusId(assignmentId);
    try {
      const res = await fetch('/api/assignments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: assignmentId, status: clean }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showNotification(data.error || 'Failed to update status', 'error');
        return;
      }
      setAssignments((prev) =>
        prev.map((item) => (item.id === assignmentId ? { ...item, status: clean } : item))
      );
      setManualStatusRowId(null);
      setManualStatusText('');
      showNotification(`Status updated to "${clean}"`, 'success');
    } catch {
      showNotification('Network error updating status', 'error');
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleDelete = (a) => {
    setDeleteError('');
    setDeleteTarget({
      id: a.id,
      label: a.kgn_case_id || a.case_id || a.applicant_name || a.id,
    });
  };

  const confirmDeleteWithPassword = async (password) => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      const res = await fetch(`/api/assignments?id=${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
        headers: { 'x-admin-password': password },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDeleteError(data.error || 'Delete failed');
        return;
      }
      setAssignments((prev) => prev.filter((a) => a.id !== deleteTarget.id));
      showNotification('Allotment removed.', 'success');
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(err.message || 'Delete failed');
    } finally {
      setDeleting(false);
    }
  };

  const openPdf = (a) => {
    if (!a.pdf_url) return;
    const win = window.open();
    if (win) {
      win.document.write(
        `<iframe src="${a.pdf_url}" style="border:0;width:100%;height:100vh;" title="${a.pdf_name || 'Case PDF'}"></iframe>`
      );
    }
  };

  return (
    <div className={styles.layoutWrapper}>
      <ArchitecturalGridSvg />
      <AdminSidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className={styles.rightSide}>
        <AdminHeader onMenuToggle={() => setSidebarOpen(!sidebarOpen)} title="Allot Cases to Employees" />

        <div className={styles.mainScrollArea}>
          <div className={styles.contentPadding}>
            <div className={styles.pageHeader}>
              <div className={styles.headerLeft}>
                <div className={styles.badgeRow}>
                  <span className={styles.portalBadge}>
                    <ShieldCheck size={14} /> Work Distribution
                  </span>
                  <span style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
                    &bull; Assign New Cases &amp; Attach Case PDFs
                  </span>
                </div>
                <h1 className={styles.pageTitle}>Allot New Case to Employee</h1>
                <p className={styles.pageSubtitle}>
                  Assign valuation work to a valuer or engineer with supporting PDF documents. It will appear immediately in their Gmail Inbox.
                </p>
              </div>

              <div className={styles.headerActions}>
                <button
                  onClick={fetchData}
                  disabled={loading}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '9px 16px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#0f172a',
                    fontSize: '0.86rem',
                    fontWeight: 600,
                    cursor: loading ? 'wait' : 'pointer',
                  }}
                >
                  <RefreshCw size={16} className={loading ? 'spin' : ''} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {notification.text && (
              <div
                style={{
                  padding: '12px 18px',
                  borderRadius: '8px',
                  marginBottom: '20px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  fontWeight: 600,
                  fontSize: '0.9rem',
                  background: notification.type === 'error' ? '#fef2f2' : '#f0fdf4',
                  color: notification.type === 'error' ? '#b91c1c' : '#15803d',
                  border: `1px solid ${notification.type === 'error' ? '#fecaca' : '#bbf7d0'}`,
                }}
              >
                {notification.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle size={18} />}
                <span>{notification.text}</span>
              </div>
            )}

            {/* ── Allotment Form Card ── */}
            <form
              onSubmit={handleSubmit}
              style={{
                background: '#ffffff',
                borderRadius: '14px',
                border: '1px solid #e2e8f0',
                padding: '24px',
                marginBottom: '28px',
                boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '18px' }}>
                <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {editingId ? <Pencil size={18} style={{ color: '#2563eb' }} /> : <Send size={18} style={{ color: '#b8860b' }} />}
                  <span>{editingId ? `Edit Allotted Case (${autoKgnCaseId}) & Add PDFs` : 'Assign Case Details'}</span>
                </h2>
                {editingId && (
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '6px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      background: '#f8fafc',
                      color: '#475569',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <X size={14} />
                    <span>Cancel Edit</span>
                  </button>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                    Select Employee / Valuer *
                  </label>
                  <select
                    required
                    value={form.employee_id}
                    onChange={(e) => setForm({ ...form, employee_id: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', background: '#ffffff', color: '#0f172a' }}
                  >
                    <option value="" style={{ color: '#0f172a', background: '#ffffff' }}>-- Choose Employee --</option>
                    {employees.map((emp) => {
                      const eid = emp.id || emp._id;
                      const name = `${emp.first_name || ''} ${emp.last_name || ''}`.trim() || emp.username;
                      return (
                        <option key={eid} value={eid} style={{ color: '#0f172a', background: '#ffffff' }}>
                          {name} {emp.city ? `(${emp.city})` : ''} — {emp.email}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                    KGN Case ID (Auto)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={autoKgnCaseId}
                    title="Auto-generated KGN Case ID (KGN-YYYY-MM-XXXX)"
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #d4af37', fontSize: '0.9rem', background: '#fffbeb', color: '#92400e', fontWeight: 700 }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                    Bank Case ID / Loan App ID
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. VISTAAR - 001"
                    value={form.case_id}
                    onChange={(e) => setForm({ ...form, case_id: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', background: '#ffffff', color: '#0f172a' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                    Applicant Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Enter borrower / applicant name"
                    value={form.applicant_name}
                    onChange={(e) => setForm({ ...form, applicant_name: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', background: '#ffffff', color: '#0f172a' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                    Contact Number
                  </label>
                  <input
                    type="tel"
                    placeholder="Enter applicant mobile"
                    value={form.contact_number}
                    onChange={(e) => setForm({ ...form, contact_number: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', background: '#ffffff', color: '#0f172a' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                    Bank / Institution Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Vistaar Finance / SBI"
                    value={form.bank_name}
                    onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', background: '#ffffff', color: '#0f172a' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                    Branch Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Anantapur / Kadapa"
                    value={form.branch_name}
                    onChange={(e) => setForm({ ...form, branch_name: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', background: '#ffffff', color: '#0f172a' }}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                    Property Address
                  </label>
                  <input
                    type="text"
                    placeholder="Full property address / survey no. / locality"
                    value={form.property_address}
                    onChange={(e) => setForm({ ...form, property_address: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', background: '#ffffff', color: '#0f172a' }}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                    Attach Multiple PDFs / Images (with Separate Title for Each)
                  </label>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '10px',
                      padding: '12px 16px',
                      borderRadius: '8px',
                      border: '1.5px dashed #b8860b',
                      background: 'rgba(184,134,11,0.05)',
                      cursor: 'pointer',
                      fontSize: '0.86rem',
                      color: '#78530c',
                      fontWeight: 600,
                    }}
                  >
                    <Upload size={17} />
                    <span>Click to select one or more PDFs / Images in a single click...</span>
                    <input
                      type="file"
                      multiple
                      accept="application/pdf,.pdf,image/*"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        handleFilesSelected(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>

                  {editingId && existingAttachments.length > 0 && (
                    <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#475569' }}>
                        Existing Attached PDFs / Images ({existingAttachments.length}):
                      </span>
                      {existingAttachments.map((att, idx) => (
                        <div
                          key={att._editKey || idx}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                            padding: '8px 12px',
                            borderRadius: '8px',
                            background: '#eff6ff',
                            border: '1px solid #bfdbfe',
                            flexWrap: 'wrap',
                          }}
                        >
                          <span style={{ fontSize: '0.74rem', fontWeight: 700, padding: '3px 8px', borderRadius: '6px', background: '#dbeafe', color: '#1d4ed8' }}>
                            SAVED #{idx + 1}
                          </span>
                          <input
                            type="text"
                            placeholder="Enter PDF / Image title..."
                            value={att.title || ''}
                            onChange={(e) =>
                              setExistingAttachments((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item))
                              )
                            }
                            style={{
                              flex: 1,
                              minWidth: '200px',
                              padding: '7px 10px',
                              borderRadius: '6px',
                              border: '1px solid #cbd5e1',
                              fontSize: '0.85rem',
                              background: '#ffffff',
                              color: '#0f172a',
                            }}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setExistingAttachments((prev) => prev.filter((_, i) => i !== idx))
                            }
                            style={{
                              border: 'none',
                              background: '#fee2e2',
                              color: '#b91c1c',
                              borderRadius: '6px',
                              padding: '5px 9px',
                              fontSize: '0.76rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {attachments.length > 0 && (
                    <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {attachments.map((att, idx) => (
                        <div
                          key={att.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                            padding: '8px 12px',
                            borderRadius: '8px',
                            background: '#f8fafc',
                            border: '1px solid #cbd5e1',
                            flexWrap: 'wrap',
                          }}
                        >
                          <span style={{ fontSize: '0.74rem', fontWeight: 700, padding: '3px 8px', borderRadius: '6px', background: att.file.type?.startsWith('image/') ? '#dbeafe' : '#fef3c7', color: att.file.type?.startsWith('image/') ? '#1d4ed8' : '#92400e' }}>
                            #{idx + 1} {att.file.type?.startsWith('image/') ? 'IMAGE' : 'PDF'}
                          </span>
                          <input
                            type="text"
                            placeholder="Enter PDF / Image title (e.g. Sale Deed, EC, Photo)..."
                            value={att.title}
                            onChange={(e) => updateAttachmentTitle(att.id, e.target.value)}
                            style={{
                              flex: 1,
                              minWidth: '200px',
                              padding: '7px 10px',
                              borderRadius: '6px',
                              border: '1px solid #cbd5e1',
                              fontSize: '0.85rem',
                              background: '#ffffff',
                              color: '#0f172a',
                            }}
                          />
                          <span style={{ fontSize: '0.76rem', color: '#64748b', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {att.file.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeAttachment(att.id)}
                            style={{
                              border: 'none',
                              background: '#fee2e2',
                              color: '#b91c1c',
                              borderRadius: '6px',
                              padding: '5px 9px',
                              fontSize: '0.76rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                    Instructions / Notes for Employee
                  </label>
                  <input
                    type="text"
                    placeholder="Urgent inspection, collect docs, etc."
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', background: '#ffffff', color: '#0f172a' }}
                  />
                </div>
              </div>

              <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={handlePreviewAutoPdf}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '10px 18px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    color: '#0f172a',
                    fontWeight: 600,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                  }}
                >
                  <FileText size={15} style={{ color: '#0b57d0' }} />
                  <span>Auto-Generate PDF</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenValuationForm}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '10px 18px',
                    borderRadius: '10px',
                    border: '1px solid #2563eb',
                    background: 'rgba(37,99,235,0.08)',
                    color: '#1d4ed8',
                    fontWeight: 700,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                  }}
                >
                  <ExternalLink size={15} />
                  <span>Create Valuation Form (Admin)</span>
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '11px 24px',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #c2954a, #9a6f25)',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.92rem',
                    cursor: submitting ? 'wait' : 'pointer',
                  }}
                >
                  <Send size={16} />
                  <span>
                    {submitting
                      ? (editingId ? 'Updating Case...' : 'Allotting Case...')
                      : (editingId ? 'Update Case & PDFs' : 'Allot Case & Send PDF')}
                  </span>
                </button>
              </div>
            </form>

            {/* ── Allotted Cases List ── */}
            <div className={styles.tableCard}>
              <div className={styles.tableResponsive}>
                <table className={styles.reportsTable}>
                  <thead>
                    <tr>
                      <th>Case ID</th>
                      <th>Assigned Employee</th>
                      <th>Applicant &amp; Bank</th>
                      <th>Property Address</th>
                      <th>Attached PDF</th>
                      <th>Status</th>
                      <th>Date</th>
                      <th style={{ textAlign: 'center' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={8} style={{ textAlign: 'center', padding: '48px', color: '#94a3b8' }}>
                          Loading allotted cases...
                        </td>
                      </tr>
                    ) : assignments.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ textAlign: 'center', padding: '48px', color: '#94a3b8' }}>
                          No cases allotted yet. Use the form above to assign work to an employee.
                        </td>
                      </tr>
                    ) : (
                      assignments.map((a) => (
                        <tr key={a.id}>
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              <span className={styles.reportIdBadge}>
                                <FileText size={12} />
                                {a.kgn_case_id || a.id.slice(-6)}
                              </span>
                              {a.case_id && (
                                <span style={{ fontSize: '0.73rem', color: '#64748b', fontWeight: 600 }}>
                                  Bank ID: {a.case_id}
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              <div style={{ fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <Users size={14} style={{ color: '#b8860b' }} />
                                <span>{a.employee_name || a.employee_id}</span>
                              </div>
                              {(a.employee_phone || getEmployeePhone(a.employee_id)) && (
                                <span style={{ fontSize: '0.76rem', color: '#475569', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
                                  <Phone size={11} style={{ color: '#1565c0' }} />
                                  {a.employee_phone || getEmployeePhone(a.employee_id)}
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <div className={styles.customerCell}>
                              <span className={styles.customerName}>{a.applicant_name || '—'}</span>
                              <span className={styles.bankName}>
                                <Building2 size={12} />
                                {a.bank_name || '—'} {a.branch_name ? `(${a.branch_name})` : ''}
                              </span>
                              {a.contact_number && (
                                <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                  <Phone size={11} /> {a.contact_number}
                                </span>
                              )}
                            </div>
                          </td>
                          <td style={{ maxWidth: '240px', fontSize: '0.82rem', color: '#475569' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'flex-start', gap: '4px' }}>
                              <MapPin size={13} style={{ flexShrink: 0, marginTop: '2px', color: '#94a3b8' }} />
                              <span>{a.property_address || '—'}</span>
                            </span>
                          </td>
                          <td>
                            {(() => {
                              const list = Array.isArray(a.attachments) && a.attachments.length > 0
                                ? a.attachments
                                : (a.pdf_url ? [{ title: a.pdf_name || 'Document.pdf', file_name: a.pdf_name || 'Document.pdf', file_url: a.pdf_url }] : []);
                              if (list.length === 0) return <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>No Files</span>;
                              return (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                  {list.map((att, idx) => (
                                    <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                      <button
                                        type="button"
                                        onClick={() => openPdf({ pdf_url: att.file_url, pdf_name: att.title || att.file_name })}
                                        className={styles.pdfBtn}
                                        title={att.file_name}
                                      >
                                        <ExternalLink size={12} />
                                        <span>{att.title || att.file_name}</span>
                                      </button>
                                      <a
                                        href={att.file_url}
                                        download={att.file_name || 'document.pdf'}
                                        className={styles.secondaryBtn}
                                        style={{ padding: '4px 8px', fontSize: '0.72rem', textDecoration: 'none' }}
                                      >
                                        <Download size={12} />
                                      </a>
                                    </div>
                                  ))}
                                </div>
                              );
                            })()}
                          </td>
                          <td style={{ minWidth: '155px' }}>
                            {manualStatusRowId === a.id ? (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                <input
                                  type="text"
                                  autoFocus
                                  placeholder="Type custom status..."
                                  value={manualStatusText}
                                  onChange={(e) => setManualStatusText(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleUpdateAssignmentStatus(a.id, manualStatusText);
                                    } else if (e.key === 'Escape') {
                                      setManualStatusRowId(null);
                                      setManualStatusText('');
                                    }
                                  }}
                                  style={{
                                    width: '100%',
                                    padding: '6px 8px',
                                    borderRadius: '6px',
                                    border: '1px solid #cbd5e1',
                                    fontSize: '0.78rem',
                                    color: '#0f172a',
                                    background: '#ffffff',
                                  }}
                                />
                                <div style={{ display: 'flex', gap: '4px' }}>
                                  <button
                                    type="button"
                                    disabled={updatingStatusId === a.id || !manualStatusText.trim()}
                                    onClick={() => handleUpdateAssignmentStatus(a.id, manualStatusText)}
                                    style={{
                                      flex: 1,
                                      padding: '4px 8px',
                                      borderRadius: '5px',
                                      border: 'none',
                                      background: '#15803d',
                                      color: '#ffffff',
                                      fontSize: '0.72rem',
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setManualStatusRowId(null);
                                      setManualStatusText('');
                                    }}
                                    style={{
                                      padding: '4px 8px',
                                      borderRadius: '5px',
                                      border: '1px solid #cbd5e1',
                                      background: '#f8fafc',
                                      color: '#475569',
                                      fontSize: '0.72rem',
                                      fontWeight: 600,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                <span
                                  style={{
                                    display: 'inline-block',
                                    alignSelf: 'flex-start',
                                    padding: '3px 8px',
                                    borderRadius: '999px',
                                    fontSize: '0.72rem',
                                    fontWeight: 700,
                                    background: '#f1f5f9',
                                    color: '#0f172a',
                                    border: '1px solid #cbd5e1',
                                    textTransform: 'capitalize',
                                  }}
                                >
                                  {(a.status || 'assigned').replace(/_/g, ' ')}
                                </span>
                                <select
                                  value={
                                    ['assigned', 'accepted', 'holded', 'under_query', 'disbursed_to_fi', 'approved', 'rejected'].includes((a.status || '').toLowerCase())
                                      ? (a.status || '').toLowerCase()
                                      : '__custom__'
                                  }
                                  disabled={updatingStatusId === a.id}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (val === '__manual__') {
                                      setManualStatusRowId(a.id);
                                      setManualStatusText(a.status || '');
                                    } else if (val !== '__custom__') {
                                      handleUpdateAssignmentStatus(a.id, val);
                                    }
                                  }}
                                  style={{
                                    padding: '5px 8px',
                                    borderRadius: '6px',
                                    border: '1px solid #cbd5e1',
                                    background: '#ffffff',
                                    color: '#0f172a',
                                    fontSize: '0.75rem',
                                    fontWeight: 600,
                                    cursor: updatingStatusId === a.id ? 'wait' : 'pointer',
                                  }}
                                >
                                  {!['assigned', 'accepted', 'holded', 'under_query', 'disbursed_to_fi', 'approved', 'rejected'].includes((a.status || '').toLowerCase()) && (
                                    <option value="__custom__">{a.status}</option>
                                  )}
                                  <option value="assigned">Assigned</option>
                                  <option value="accepted">Accepted</option>
                                  <option value="holded">Holded</option>
                                  <option value="under_query">Under Query</option>
                                  <option value="disbursed_to_fi">Disbursed to FI</option>
                                  <option value="approved">Approved</option>
                                  <option value="rejected">Rejected</option>
                                  <option value="__manual__">Manual Entry...</option>
                                </select>
                              </div>
                            )}
                          </td>
                          <td style={{ fontSize: '0.8rem', color: '#64748b' }}>
                            {a.created_at ? new Date(a.created_at).toLocaleDateString('en-IN') : 'Recent'}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', justifyContent: 'center' }}>
                              <button
                                type="button"
                                onClick={() => handleOpenRowAutoPdf(a)}
                                className={styles.secondaryBtn}
                                style={{
                                  padding: '5px 10px',
                                  fontSize: '0.76rem',
                                  borderColor: '#b8860b',
                                  color: '#92400e',
                                  background: '#fef3c7',
                                  fontWeight: 700,
                                }}
                                title="Auto-generate Case Allotment PDF"
                              >
                                <FileText size={12} />
                                <span>Auto PDF</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleStartEdit(a)}
                                className={styles.secondaryBtn}
                                style={{ padding: '5px 10px', fontSize: '0.76rem', borderColor: '#2563eb', color: '#1d4ed8', background: '#eff6ff' }}
                                title="Edit case details or add more PDFs"
                              >
                                <Pencil size={12} />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(a)}
                                className={styles.rejectBtn}
                                title="Remove allotment (requires admin password)"
                              >
                                <Trash2 size={13} />
                                <span>Remove</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          <Footer />
        </div>
      </div>

      <AdminPasswordModal
        isOpen={Boolean(deleteTarget)}
        title="Admin Approval Required"
        description={`Enter your admin password to permanently remove allotted case "${deleteTarget?.label || ''}".`}
        confirmLabel="Verify & Remove"
        loading={deleting}
        error={deleteError}
        onConfirm={confirmDeleteWithPassword}
        onClose={() => !deleting && setDeleteTarget(null)}
      />
    </div>
  );
}


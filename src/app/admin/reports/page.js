'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import AdminSidebar from '@/components/admin/AdminSidebar';
import AdminHeader from '@/components/admin/AdminHeader';
import Footer from '@/components/footer/Footer';
import styles from './AdminReports.module.css';
import { 
  FileText, 
  CheckCircle, 
  XCircle, 
  Clock, 
  Search, 
  RefreshCw, 
  Eye, 
  Building2, 
  User, 
  Calendar, 
  AlertCircle,
  ExternalLink,
  ShieldCheck,
  Check,
  X,
  MapPin,
  IndianRupee,
  Briefcase,
  Pencil,
  Lock,
  Unlock,
  Send,
  Download,
  FileSpreadsheet,
  Trash2,
} from 'lucide-react';
import { ArchitecturalGridSvg, KgnCrest } from '@/components/common/SvgDecorations';
import AdminPasswordModal from '@/components/admin/AdminPasswordModal';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import ExcelJS from 'exceljs';

export default function AdminReportsPage() {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [reports, setReports] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [exportFromDate, setExportFromDate] = useState('');
  const [exportToDate, setExportToDate] = useState('');
  const [exportingExcel, setExportingExcel] = useState(false);
  const [notification, setNotification] = useState({ text: '', type: '' });
  const [selectedReport, setSelectedReport] = useState(null); // For detail preview modal

  const showNotification = (text, type = 'success') => {
    setNotification({ text, type });
    setTimeout(() => setNotification({ text: '', type: '' }), 4000);
  };

  const [downloadingId, setDownloadingId] = useState(null);

  const handleDownloadZip = async (r) => {
    const repId = r.id || r._id;
    setDownloadingId(repId);
    try {
      const zip = new JSZip();
      const caseId = r.institution_details?.loan_application_id || r.case_id || r.report_number || repId;
      const mobile = (
        r.institution_details?.applicant_contact_number ||
        r.institution_details?.contact_number ||
        r.institution_details?.mobile ||
        r.phone_number || r.mobile_number || r.mobile || 'NA'
      ).replace(/\s+/g, '');
      const folderName = `${caseId}_${mobile}`;
      const folder = zip.folder(folderName);

      const errors = [];

      // Fetch full report details so we have all photoGroups & photos
      let fullReport = r;
      try {
        const fullRes = await fetch(`/api/valuations/${encodeURIComponent(repId)}/full_details`);
        if (fullRes.ok) {
          fullReport = await fullRes.json();
        }
      } catch (_) {}

      // 1. WORD (.docx) + PDF (.pdf) reports in parallel
      await Promise.all([
        (async () => {
          try {
            const wordRes = await fetch(`/api/valuations/${encodeURIComponent(repId)}/generate-word`);
            if (wordRes.ok) {
              const wordBlob = await wordRes.blob();
              folder.file(`${caseId}_Valuation_Report.docx`, wordBlob);
            } else {
              errors.push('Word (.docx) not available');
            }
          } catch (e) {
            errors.push('Word (.docx) fetch failed');
          }
        })(),
        (async () => {
          try {
            const pdfRes = await fetch(`/api/valuations/${encodeURIComponent(repId)}/generate-pdf`);
            if (pdfRes.ok) {
              const pdfBlob = await pdfRes.blob();
              folder.file(`${caseId}_Valuation_Report.pdf`, pdfBlob);
            } else {
              errors.push('PDF not available');
            }
          } catch (e) {
            errors.push('PDF fetch failed');
          }
        })(),
      ]);

      // 2. Photographs — organized into individual group folders
      const sanitizeFolderName = (str, fallback) => {
        const cleaned = (str || '').toString().trim().replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
        return cleaned || fallback;
      };

      const addPhotoToFolder = async (targetFolder, photoUrl, baseName) => {
        if (!photoUrl || typeof photoUrl !== 'string') return false;
        try {
          if (photoUrl.startsWith('data:image/')) {
            const matches = photoUrl.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
            if (matches) {
              const ext = matches[1] === 'jpeg' ? 'jpg' : matches[1];
              targetFolder.file(`${baseName}.${ext}`, matches[2], { base64: true });
              return true;
            }
          } else {
            const imgRes = await fetch(photoUrl);
            if (imgRes.ok) {
              const imgBlob = await imgRes.blob();
              const rawExt = imgRes.headers.get('content-type')?.split('/')[1] || 'jpg';
              const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
              targetFolder.file(`${baseName}.${ext}`, imgBlob);
              return true;
            }
          }
        } catch (e) {
          errors.push(`${baseName} failed`);
        }
        return false;
      };

      const photosRoot = folder.folder('Photos');
      let photoCount = 0;

      const photoGroups = Array.isArray(fullReport.photoGroups) ? fullReport.photoGroups : [];
      if (photoGroups.length > 0) {
        for (let gIdx = 0; gIdx < photoGroups.length; gIdx++) {
          const grp = photoGroups[gIdx];
          const grpName = sanitizeFolderName(grp.note, `Group_${gIdx + 1}`);
          const grpFolder = photosRoot.folder(`${gIdx + 1}_${grpName}`);
          const grpPhotos = Array.isArray(grp.photos) ? grp.photos : [];
          let pNum = 1;
          for (const p of grpPhotos) {
            const src = p?.photo || p?.preview || p?.url;
            if (!src) continue;
            const desc = sanitizeFolderName(p.description, `Photo_${pNum}`);
            const ok = await addPhotoToFolder(grpFolder, src, `${pNum}_${desc}`);
            if (ok) {
              photoCount++;
              pNum++;
            }
          }
        }
      } else if (Array.isArray(fullReport.photos) && fullReport.photos.length > 0) {
        // Group flat photos by group_note / group_id
        const grouped = new Map();
        fullReport.photos.forEach((p, idx) => {
          const key = p.group_note || p.group_id || 'General';
          if (!grouped.has(key)) grouped.set(key, []);
          grouped.get(key).push({ ...p, _idx: idx + 1 });
        });
        let gNum = 1;
        for (const [grpLabel, items] of grouped.entries()) {
          const grpFolder = photosRoot.folder(`${gNum}_${sanitizeFolderName(grpLabel, `Group_${gNum}`)}`);
          let pNum = 1;
          for (const p of items) {
            const src = p?.photo || p?.preview || p?.url;
            if (!src) continue;
            const desc = sanitizeFolderName(p.description, `Photo_${pNum}`);
            const ok = await addPhotoToFolder(grpFolder, src, `${pNum}_${desc}`);
            if (ok) {
              photoCount++;
              pNum++;
            }
          }
          gNum++;
        }
      }

      // 3. JSON data export & Summary TXT
      folder.file(`${caseId}_Data.json`, JSON.stringify(fullReport, null, 2));

      const customerName = fullReport.customer_name || fullReport.institution_details?.applicant_name || 'N/A';
      const bankName = fullReport.institution_details?.bank_name || fullReport.bank_name || 'N/A';
      const locality = fullReport.property_identification?.locality_name || fullReport.locality_name || 'N/A';
      const finalVal = fullReport.final_valuation?.final_market_value || fullReport.final_market_value || 'N/A';
      const summary = [
        'KGN ASSOCIATES — VALUATION REPORT SUMMARY',
        '==========================================',
        `Case ID       : ${caseId}`,
        `Mobile        : ${mobile}`,
        `Customer      : ${customerName}`,
        `Bank          : ${bankName}`,
        `Locality      : ${locality}`,
        `Status        : ${fullReport.status || 'N/A'}`,
        `Final Value   : ${finalVal}`,
        `Photos        : ${photoCount}`,
        `Generated On  : ${new Date().toLocaleString('en-IN')}`,
        '',
        errors.length ? 'NOTES: ' + errors.join('; ') : '',
      ].join('\n');
      folder.file(`${caseId}_Summary.txt`, summary);

      const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
      saveAs(zipBlob, `${folderName}.zip`);
      showNotification(`ZIP downloaded: ${folderName}.zip (Word + PDF + ${photoCount} Photos)`, 'success');
    } catch (err) {
      console.error('ZIP download failed:', err);
      showNotification('ZIP download failed. Please try again.', 'error');
    } finally {
      setDownloadingId(null);
    }
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      const [repRes, usersRes] = await Promise.all([
        fetch('/api/valuations?limit=100'),
        fetch('/api/users')
      ]);

      const repData = await repRes.json();
      const usersData = await usersRes.json();

      if (repData && repData.results) {
        setReports(repData.results);
      } else if (Array.isArray(repData)) {
        setReports(repData);
      }

      if (usersData && usersData.users) {
        setUsers(usersData.users);
      }
    } catch (err) {
      console.error('Failed to load reports data:', err);
      showNotification('Failed to load reports from server', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Map employee name from createdBy or fallback to assigned valuer
  const getEmployeeInfo = (report) => {
    const creatorId = report.createdBy || report.created_by;
    if (creatorId) {
      const match = users.find(u => u.id === creatorId || u._id === creatorId);
      if (match) {
        const fullName = `${match.first_name || ''} ${match.last_name || ''}`.trim() || match.username;
        return {
          name: fullName,
          role: (match.role === 'valuer' || !match.role) ? 'Engineer' : match.role,
          city: match.city || '',
          initials: fullName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'EM',
        };
      }
    }

    const valuerName = report.final_valuation?.valuer_name || 
      report.institution_details?.valuer_name || 
      report.institution_details?.applicant_name ? 'Rajesh Kumar' : 'Certified Engineer';

    return {
      name: valuerName,
      role: 'Engineer',
      city: 'Surat',
      initials: valuerName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'EN',
    };
  };

  // Status update: Approve or Reject
  const handleUpdateStatus = async (reportId, newStatus) => {
    setUpdatingId(reportId);
    try {
      const res = await fetch('/api/admin/reports/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: reportId, status: newStatus }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        showNotification(`Report marked as ${newStatus.toUpperCase()}`, 'success');
        setReports(prev => prev.map(r => r.id === reportId ? { ...r, status: newStatus } : r));
        if (selectedReport && selectedReport.id === reportId) {
          setSelectedReport(prev => ({ ...prev, status: newStatus }));
        }
      } else {
        showNotification(data.error || 'Failed to update status', 'error');
      }
    } catch {
      showNotification('Network error updating status', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  const handleDeleteReport = (reportId, reportLabel) => {
    setDeleteError('');
    setDeleteTarget({ id: reportId, label: reportLabel || reportId });
  };

  const confirmDeleteWithPassword = async (password) => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    setUpdatingId(deleteTarget.id);
    try {
      const res = await fetch(`/api/valuations/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
        headers: { 'x-admin-password': password },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showNotification(`Report ${deleteTarget.label} deleted`, 'success');
        setReports(prev => prev.filter(r => r.id !== deleteTarget.id));
        if (selectedReport && selectedReport.id === deleteTarget.id) {
          setSelectedReport(null);
        }
        setDeleteTarget(null);
      } else {
        setDeleteError(data.error || 'Failed to delete report');
      }
    } catch {
      setDeleteError('Network error deleting report');
    } finally {
      setDeleting(false);
      setUpdatingId(null);
    }
  };

  // Toggle employee edit access (granting access when employee calls for corrections)
  const handleToggleEmployeeEdit = async (reportId, currentAccess) => {
    setUpdatingId(reportId);
    const newAccess = !currentAccess;
    try {
      const res = await fetch('/api/admin/reports/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: reportId,
          allow_employee_edit: newAccess,
          status: newAccess ? 'correction_needed' : undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showNotification(
          newAccess
            ? 'Edit access granted to valuer (sent back for corrections)'
            : 'Employee edit access revoked / locked',
          'success'
        );
        setReports(prev => prev.map(r => (r.id === reportId || r._id === reportId) ? {
          ...r,
          allow_employee_edit: newAccess,
          status: newAccess ? 'correction_needed' : (r.status === 'correction_needed' ? 'pending' : r.status),
        } : r));
        if (selectedReport && (selectedReport.id === reportId || selectedReport._id === reportId)) {
          setSelectedReport(prev => ({
            ...prev,
            allow_employee_edit: newAccess,
            status: newAccess ? 'correction_needed' : (prev.status === 'correction_needed' ? 'pending' : prev.status),
          }));
        }
      } else {
        showNotification(data.error || 'Failed to update edit access', 'error');
      }
    } catch {
      showNotification('Network error updating edit access', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  // Filtered reports
  const filteredReports = useMemo(() => {
    return reports.filter(r => {
      const customer = (r.customer_name || r.institution_details?.applicant_name || r.applicant_name || '').toLowerCase();
      const repNo = (r.report_number || '').toLowerCase();
      const bank = (r.institution_details?.bank_name || r.bank_name || '').toLowerCase();
      const locality = (r.property_identification?.locality_name || r.locality_name || '').toLowerCase();
      const emp = getEmployeeInfo(r).name.toLowerCase();
      const mobile = (r.institution_details?.contact_number || r.institution_details?.mobile || r.phone_number || r.mobile_number || r.mobile || '').replace(/\s+/g, '').toLowerCase();
      const caseId = (r.institution_details?.loan_application_id || r.case_id || r.id || '').toString().toLowerCase();
      const q = searchQuery.toLowerCase().replace(/\s+/g, '');

      const matchSearch = !q || customer.includes(q) || repNo.includes(q) || bank.includes(q) || locality.includes(q) || emp.includes(q) || mobile.includes(q) || caseId.includes(q);

      const rStatus = (r.status || 'draft').toLowerCase();
      const matchStatus = 
        selectedStatus === 'all' ||
        (selectedStatus === 'approved' && (rStatus === 'approved' || rStatus === 'completed')) ||
        (selectedStatus === 'rejected' && rStatus === 'rejected') ||
        (selectedStatus === 'pending' && (rStatus === 'pending' || rStatus === 'in_progress')) ||
        (selectedStatus === 'holded' && rStatus === 'holded') ||
        (selectedStatus === 'disbursed_to_fi' && rStatus === 'disbursed_to_fi') ||
        (selectedStatus === 'under_query' && rStatus === 'under_query') ||
        (selectedStatus === 'others' && (rStatus === 'others' || rStatus.startsWith('others:'))) ||
        (selectedStatus === 'draft' && rStatus === 'draft');

      let matchDate = true;
      if (exportFromDate || exportToDate) {
        const rawDate = r.institution_details?.date_of_report || r.final_valuation?.report_date || r.created_at || r.updated_at;
        const parsed = rawDate ? new Date(rawDate) : null;
        if (!parsed || Number.isNaN(parsed.getTime())) {
          matchDate = false;
        } else {
          const ymd = parsed.toISOString().slice(0, 10);
          if (exportFromDate && ymd < exportFromDate) matchDate = false;
          if (exportToDate && ymd > exportToDate) matchDate = false;
        }
      }

      return matchSearch && matchStatus && matchDate;
    });
  }, [reports, searchQuery, selectedStatus, exportFromDate, exportToDate, users]);

  // Excel (.xlsx) Export with yellow header matching KGN sheet format
  const handleExportExcel = async () => {
    if (filteredReports.length === 0) {
      showNotification('No reports found for the selected date/filter criteria.', 'error');
      return;
    }
    setExportingExcel(true);
    try {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Valuation Reports');

      const columns = [
        { header: 'S.NO', key: 'sno', width: 8 },
        { header: 'REPORT DATE', key: 'report_date', width: 15 },
        { header: 'INSTITUTION NAME', key: 'institution_name', width: 20 },
        { header: 'BANK NAME', key: 'bank_name', width: 24 },
        { header: 'TYPE OF CASE', key: 'type_of_case', width: 15 },
        { header: 'BRANCH NAME', key: 'branch_name', width: 18 },
        { header: 'KGN CASE ID', key: 'kgn_case_id', width: 20 },
        { header: 'BANK CASE ID', key: 'bank_case_id', width: 22 },
        { header: 'NAME OF THE APPLICANT', key: 'applicant_name', width: 26 },
        { header: 'CONTACT', key: 'contact', width: 18 },
        { header: 'PROPERTY ADDRESS', key: 'property_address', width: 48 },
        { header: 'DISTANCE FROM BRANCH', key: 'distance_from_branch', width: 18 },
        { header: 'BILL AMOUNT', key: 'bill_amount', width: 16 },
        { header: 'VISITED PERSON', key: 'visited_person', width: 22 },
        { header: 'AMOUNT TO VISIT PERSON', key: 'amount_to_visit_person', width: 20 },
        { header: 'FILE STATUS', key: 'file_status', width: 15 },
      ];
      sheet.columns = columns;

      // Style header row (yellow background #FFFF00, bold black text, thin borders)
      const headerRow = sheet.getRow(1);
      headerRow.height = 28;
      headerRow.eachCell((cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFFFF00' },
        };
        cell.font = {
          name: 'Calibri',
          size: 10,
          bold: true,
          color: { argb: 'FF000000' },
        };
        cell.alignment = {
          vertical: 'middle',
          horizontal: 'center',
          wrapText: true,
        };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FF94A3B8' } },
          left: { style: 'thin', color: { argb: 'FF94A3B8' } },
          bottom: { style: 'thin', color: { argb: 'FF94A3B8' } },
          right: { style: 'thin', color: { argb: 'FF94A3B8' } },
        };
      });

      sheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: columns.length },
      };

      const formatExcelDate = (raw) => {
        if (!raw) return 'NA';
        const d = new Date(raw);
        if (Number.isNaN(d.getTime())) return String(raw);
        return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
      };

      filteredReports.forEach((r, idx) => {
        const inst = r.institution_details || r.institutionDetails || {};
        const prop = r.property_identification || r.propertyIdentification || {};
        const chars = r.property_characteristics || r.propertyCharacteristics || {};
        const finalVal = r.final_valuation || r.finalValuation || {};
        const emp = getEmployeeInfo(r);

        const rawDate = inst.date_of_report || finalVal.report_date || r.created_at || r.updated_at;
        const dist = chars.distance_from_branch_km;
        const distVal = dist !== undefined && dist !== null && String(dist).trim() !== '' ? String(dist) : 'NA';
        const billVal = finalVal.final_market_value || r.final_market_value || '';
        const statusLower = (r.status || 'draft').toLowerCase();
        const fileStatus =
          statusLower === 'approved' || statusLower === 'completed'
            ? 'CLOSED'
            : statusLower.toUpperCase();

        const repIdStr = (r.id || r._id || '').toString();
        const kgnCaseId = r.report_number || `KGN-2026-${repIdStr.slice(-4)}`;
        const bankCaseId = inst.loan_application_id || r.case_id || 'NA';

        const row = sheet.addRow({
          sno: idx + 1,
          report_date: formatExcelDate(rawDate),
          institution_name: (inst.vendor_engineer_institution_name || 'KGN ASSOCIATES').toUpperCase(),
          bank_name: (inst.bank_name || r.bank_name || 'NA').toUpperCase(),
          type_of_case: 'REGULAR',
          branch_name: (inst.branch_name || 'NA').toUpperCase(),
          kgn_case_id: kgnCaseId,
          bank_case_id: bankCaseId,
          applicant_name: (inst.applicant_name || r.customer_name || 'NA').toUpperCase(),
          contact: inst.applicant_contact_number || inst.contact_number || inst.mobile || r.phone_number || 'NA',
          property_address: (prop.address_as_per_actual_site || prop.address_as_per_documents || prop.locality_name || 'NA').toUpperCase(),
          distance_from_branch: distVal,
          bill_amount: billVal !== '' ? Number(billVal) || billVal : '',
          visited_person: (inst.site_engineer_name || emp.name || 'NA').toUpperCase(),
          amount_to_visit_person: '',
          file_status: fileStatus,
        });

        row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
          cell.alignment = {
            vertical: 'middle',
            horizontal: colNumber === 11 ? 'left' : 'center',
            wrapText: true,
          };
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          };
        });
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const dateTag =
        exportFromDate || exportToDate
          ? `${exportFromDate || 'start'}_to_${exportToDate || 'end'}`
          : new Date().toISOString().slice(0, 10);
      saveAs(blob, `KGN_Valuation_Reports_${dateTag}.xlsx`);
      showNotification(`Excel exported (${filteredReports.length} reports)`, 'success');
    } catch (err) {
      console.error('Excel export failed:', err);
      showNotification('Excel export failed. Please try again.', 'error');
    } finally {
      setExportingExcel(false);
    }
  };

  // Metric counts
  const counts = useMemo(() => {
    const total = reports.length;
    const approved = reports.filter(r => r.status === 'approved' || r.status === 'completed').length;
    const rejected = reports.filter(r => r.status === 'rejected').length;
    const pending = reports.filter(r => r.status === 'pending' || r.status === 'in_progress').length;
    const holded = reports.filter(r => r.status === 'holded').length;
    const disbursed_to_fi = reports.filter(r => r.status === 'disbursed_to_fi').length;
    const under_query = reports.filter(r => r.status === 'under_query').length;
    const others = reports.filter(r => r.status === 'others' || (r.status || '').toLowerCase().startsWith('others:')).length;
    const draft = reports.filter(r => r.status === 'draft' || !r.status).length;
    return { total, approved, rejected, pending, holded, disbursed_to_fi, under_query, others, draft };
  }, [reports]);

  const formatCurrency = (val) => {
    const n = Number(val) || 0;
    return `₹ ${n.toLocaleString('en-IN')}`;
  };

  const getStatusBadge = (status, allowEdit) => {
    const raw = status || 'draft';
    const s = raw.toLowerCase();
    if (s === 'correction_needed' || allowEdit) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          <span className={styles.statusBadge} style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#d97706', border: '1px solid rgba(245, 158, 11, 0.4)' }}>
            <Unlock size={12} /> Sent for Correction
          </span>
          <span style={{ fontSize: '0.68rem', color: '#10b981', fontWeight: 600 }}>
            ● Valuer Has Edit Access
          </span>
        </div>
      );
    }
    if (s === 'approved' || s === 'completed') {
      return <span className={`${styles.statusBadge} ${styles.statusApproved}`}><CheckCircle size={13} /> Approved</span>;
    }
    if (s === 'rejected') {
      return <span className={`${styles.statusBadge} ${styles.statusRejected}`}><XCircle size={13} /> Rejected</span>;
    }
    if (s === 'holded') {
      return (
        <span className={styles.statusBadge} style={{ background: 'rgba(245, 158, 11, 0.14)', color: '#b45309', border: '1px solid rgba(245, 158, 11, 0.4)' }}>
          <Clock size={13} /> Holded
        </span>
      );
    }
    if (s === 'disbursed_to_fi') {
      return (
        <span className={styles.statusBadge} style={{ background: 'rgba(37, 99, 235, 0.12)', color: '#1d4ed8', border: '1px solid rgba(37, 99, 235, 0.35)' }}>
          <Send size={13} /> Disbursed to FI
        </span>
      );
    }
    if (s === 'under_query') {
      return (
        <span className={styles.statusBadge} style={{ background: 'rgba(147, 51, 234, 0.12)', color: '#7e22ce', border: '1px solid rgba(147, 51, 234, 0.35)' }}>
          <AlertCircle size={13} /> Under Query
        </span>
      );
    }
    if (s === 'others' || s.startsWith('others:')) {
      const customText = raw.includes(':') ? raw.split(':').slice(1).join(':').trim() : '';
      return (
        <span className={styles.statusBadge} style={{ background: 'rgba(100, 116, 139, 0.14)', color: '#334155', border: '1px solid rgba(100, 116, 139, 0.35)' }}>
          <FileText size={13} /> {customText ? `Others: ${customText}` : 'Others'}
        </span>
      );
    }
    if (s === 'pending' || s === 'in_progress') {
      return <span className={`${styles.statusBadge} ${styles.statusPending}`}><Clock size={13} /> Under Review</span>;
    }
    return <span className={`${styles.statusBadge} ${styles.statusDraft}`}><FileText size={13} /> Draft</span>;
  };

  const handleStatusSelectChange = (repId, nextVal) => {
    if (!nextVal) return;
    if (nextVal === 'others') {
      const custom = window.prompt('Enter custom status / remark (optional):', '');
      if (custom === null) return;
      const trimmed = custom.trim();
      handleUpdateStatus(repId, trimmed ? `others: ${trimmed.slice(0, 38)}` : 'others');
      return;
    }
    handleUpdateStatus(repId, nextVal);
  };

  return (
    <div className={styles.layoutWrapper}>
      <ArchitecturalGridSvg />
      <AdminSidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className={styles.rightSide}>
        <AdminHeader onMenuToggle={() => setSidebarOpen(!sidebarOpen)} title="Valuation Reports Management" />

        <div className={styles.mainScrollArea}>
          <div className={styles.contentPadding}>

            {/* Page Header */}
            <div className={styles.pageHeader}>
              <div className={styles.headerLeft}>
                <div className={styles.badgeRow}>
                  <span className={styles.portalBadge}>
                    <ShieldCheck size={14} /> Institutional Oversight
                  </span>
                  <span style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
                    &bull; Bank Reports Approval &amp; Verification
                  </span>
                </div>
                <h1 className={styles.pageTitle}>Valuation Reports</h1>
                <p className={styles.pageSubtitle}>
                  Review customer valuation submissions, inspect certified bank dossier PDFs, and moderate approval or rejection statuses.
                </p>
              </div>

              <div className={styles.headerActions}>
                <button 
                  onClick={fetchData} 
                  className={styles.secondaryBtn} 
                  title="Refresh Reports"
                  disabled={loading}
                >
                  <RefreshCw size={16} className={loading ? 'spin' : ''} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {/* Notification Banner */}
            {notification.text && (
              <div style={{
                padding: '12px 18px',
                borderRadius: '8px',
                marginBottom: '20px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                fontSize: '0.92rem',
                background: notification.type === 'error' ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                border: `1px solid ${notification.type === 'error' ? '#ef4444' : '#10b981'}`,
                color: notification.type === 'error' ? '#fca5a5' : '#6ee7b7',
              }}>
                {notification.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle size={18} />}
                <span>{notification.text}</span>
              </div>
            )}

            {/* 4 Stats Cards */}
            <div className={styles.statsRow}>
              <div className={styles.statCard}>
                <div className={styles.statIconBox} style={{ background: 'rgba(59, 130, 246, 0.12)', color: '#60a5fa' }}>
                  <FileText size={20} />
                </div>
                <div className={styles.statCardContent}>
                  <span className={styles.statLabel}>Total Reports</span>
                  <span className={styles.statValue}>{counts.total}</span>
                </div>
              </div>

              <div className={styles.statCard}>
                <div className={styles.statIconBox} style={{ background: 'rgba(16, 185, 129, 0.12)', color: '#10b981' }}>
                  <CheckCircle size={20} />
                </div>
                <div className={styles.statCardContent}>
                  <span className={styles.statLabel}>Approved</span>
                  <span className={styles.statValue} style={{ color: '#34d399' }}>{counts.approved}</span>
                </div>
              </div>

              <div className={styles.statCard}>
                <div className={styles.statIconBox} style={{ background: 'rgba(245, 158, 11, 0.12)', color: '#f59e0b' }}>
                  <Clock size={20} />
                </div>
                <div className={styles.statCardContent}>
                  <span className={styles.statLabel}>Under Review</span>
                  <span className={styles.statValue} style={{ color: '#fbbf24' }}>{counts.pending}</span>
                </div>
              </div>

              <div className={styles.statCard}>
                <div className={styles.statIconBox} style={{ background: 'rgba(239, 68, 68, 0.12)', color: '#ef4444' }}>
                  <XCircle size={20} />
                </div>
                <div className={styles.statCardContent}>
                  <span className={styles.statLabel}>Rejected</span>
                  <span className={styles.statValue} style={{ color: '#f87171' }}>{counts.rejected}</span>
                </div>
              </div>
            </div>

            {/* Filter and Search Toolbar */}
            <div className={styles.toolbarCard} style={{ flexWrap: 'wrap', gap: '12px' }}>
              <div className={styles.searchBox}>
                <Search size={16} className={styles.searchIcon} />
                <input
                  type="text"
                  placeholder="Search by customer, mobile, case ID, report # or bank..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={styles.searchInput}
                />
              </div>

              {/* Date Range + Excel Download */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '5px 10px' }}>
                  <Calendar size={14} style={{ color: '#64748b' }} />
                  <input
                    type="date"
                    value={exportFromDate}
                    onChange={(e) => setExportFromDate(e.target.value)}
                    title="From Date"
                    style={{ border: 'none', background: 'transparent', fontSize: '0.8rem', color: '#1e293b', outline: 'none' }}
                  />
                  <span style={{ color: '#94a3b8', fontSize: '0.78rem' }}>to</span>
                  <input
                    type="date"
                    value={exportToDate}
                    onChange={(e) => setExportToDate(e.target.value)}
                    title="To Date"
                    style={{ border: 'none', background: 'transparent', fontSize: '0.8rem', color: '#1e293b', outline: 'none' }}
                  />
                  {(exportFromDate || exportToDate) && (
                    <button
                      type="button"
                      onClick={() => { setExportFromDate(''); setExportToDate(''); }}
                      title="Clear dates"
                      style={{ border: 'none', background: 'transparent', color: '#64748b', cursor: 'pointer', display: 'flex', padding: 0 }}
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleExportExcel}
                  disabled={exportingExcel}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    borderRadius: '8px',
                    border: '1px solid rgba(21, 128, 61, 0.4)',
                    background: 'rgba(22, 163, 74, 0.12)',
                    color: '#15803d',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: exportingExcel ? 'wait' : 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                  title="Download Excel (.xlsx) for selected date range"
                >
                  <FileSpreadsheet size={15} />
                  <span>{exportingExcel ? 'Exporting...' : 'Download Excel'}</span>
                </button>
              </div>

              <div className={styles.filterTabs}>
                <button
                  className={`${styles.filterTab} ${selectedStatus === 'all' ? styles.filterTabActive : ''}`}
                  onClick={() => setSelectedStatus('all')}
                >
                  <span>All</span>
                  <span className={styles.tabCount}>{counts.total}</span>
                </button>
                <button
                  className={`${styles.filterTab} ${selectedStatus === 'approved' ? styles.filterTabActive : ''}`}
                  onClick={() => setSelectedStatus('approved')}
                >
                  <span>Approved</span>
                  <span className={styles.tabCount}>{counts.approved}</span>
                </button>
                <button
                  className={`${styles.filterTab} ${selectedStatus === 'pending' ? styles.filterTabActive : ''}`}
                  onClick={() => setSelectedStatus('pending')}
                >
                  <span>Pending</span>
                  <span className={styles.tabCount}>{counts.pending}</span>
                </button>
                <button
                  className={`${styles.filterTab} ${selectedStatus === 'rejected' ? styles.filterTabActive : ''}`}
                  onClick={() => setSelectedStatus('rejected')}
                >
                  <span>Rejected</span>
                  <span className={styles.tabCount}>{counts.rejected}</span>
                </button>
                <button
                  className={`${styles.filterTab} ${selectedStatus === 'holded' ? styles.filterTabActive : ''}`}
                  onClick={() => setSelectedStatus('holded')}
                >
                  <span>Holded</span>
                  <span className={styles.tabCount}>{counts.holded}</span>
                </button>
                <button
                  className={`${styles.filterTab} ${selectedStatus === 'disbursed_to_fi' ? styles.filterTabActive : ''}`}
                  onClick={() => setSelectedStatus('disbursed_to_fi')}
                >
                  <span>Disbursed to FI</span>
                  <span className={styles.tabCount}>{counts.disbursed_to_fi}</span>
                </button>
                <button
                  className={`${styles.filterTab} ${selectedStatus === 'under_query' ? styles.filterTabActive : ''}`}
                  onClick={() => setSelectedStatus('under_query')}
                >
                  <span>Under Query</span>
                  <span className={styles.tabCount}>{counts.under_query}</span>
                </button>
                <button
                  className={`${styles.filterTab} ${selectedStatus === 'others' ? styles.filterTabActive : ''}`}
                  onClick={() => setSelectedStatus('others')}
                >
                  <span>Others</span>
                  <span className={styles.tabCount}>{counts.others}</span>
                </button>
              </div>
            </div>

            {/* Table Card */}
            <div className={styles.tableCard}>
              <div className={styles.tableResponsive}>
                <table className={styles.reportsTable}>
                  <thead>
                    <tr>
                      <th>Report #</th>
                      <th>Customer Name</th>
                      <th>Employee (Engineer)</th>
                      <th>Valuation Value</th>
                      <th>Date</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'center' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', padding: '60px 20px', color: '#94a3b8' }}>
                          <RefreshCw size={24} className="spin" style={{ margin: '0 auto 12px auto', display: 'block' }} />
                          <span>Loading valuation reports...</span>
                        </td>
                      </tr>
                    ) : filteredReports.length === 0 ? (
                      <tr>
                        <td colSpan={7}>
                          <div className={styles.emptyState}>
                            <FileText size={44} className={styles.emptyIcon} />
                            <div className={styles.emptyTitle}>No valuation reports found</div>
                            <div className={styles.emptySubtitle}>
                              {searchQuery || selectedStatus !== 'all' 
                                ? 'Try adjusting your search criteria or filter options.' 
                                : 'New reports submitted by valuers will appear here.'}
                            </div>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      filteredReports.map((r) => {
                        const repId = r.id || r._id;
                        const customerName = r.customer_name || 
                          r.institution_details?.applicant_name || 
                          r.applicant_name || 
                          'Confidential Client';
                        const bankName = r.institution_details?.bank_name || r.bank_name || 'Bank Valuation';
                        const emp = getEmployeeInfo(r);
                        const valuationValue = r.final_valuation?.final_market_value || r.final_market_value || 0;
                        const dateStr = r.institution_details?.date_of_report || r.created_at || r.updated_at;
                        const formattedDate = dateStr ? new Date(dateStr).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric'
                        }) : 'N/A';
                        const isUpdating = updatingId === repId;
                        const isApproved = r.status === 'approved' || r.status === 'completed';
                        const isRejected = r.status === 'rejected';

                        return (
                          <tr key={repId}>
                            {/* Report # */}
                            <td>
                              <span className={styles.reportIdBadge}>
                                <FileText size={12} />
                                {r.report_number || `KGN-${repId.toString().slice(-6)}`}
                              </span>
                            </td>

                            {/* Customer Name */}
                            <td>
                              <div className={styles.customerCell}>
                                <span className={styles.customerName}>{customerName}</span>
                                <span className={styles.bankName}>
                                  <Building2 size={12} />
                                  {bankName}
                                </span>
                              </div>
                            </td>

                            {/* Employee Name */}
                            <td>
                              <div className={styles.employeeCell}>
                                <div className={styles.empAvatar} title={emp.role}>
                                  {emp.initials}
                                </div>
                                <div className={styles.empMeta}>
                                  <span className={styles.empName}>{emp.name}</span>
                                  <span className={styles.empCity}>
                                    {emp.city ? `${emp.city} • ` : ''}{emp.role}
                                  </span>
                                </div>
                              </div>
                            </td>

                            {/* Value */}
                            <td>
                              <span style={{ fontWeight: 800, color: '#1e293b' }}>
                                {formatCurrency(valuationValue)}
                              </span>
                            </td>

                            {/* Date */}
                            <td>
                              <span style={{ color: '#94a3b8', fontSize: '0.85rem' }}>
                                {formattedDate}
                              </span>
                            </td>

                            {/* Status */}
                            <td>
                              {getStatusBadge(r.status, Boolean(r.allow_employee_edit))}
                            </td>

                            {/* Actions: View PDF, Edit, Grant/Revoke Access, Approve, Reject */}
                            <td>
                              <div className={styles.actionsCell}>
                                {/* View PDF button */}
                                <a
                                  href={`/api/valuations/${encodeURIComponent(repId)}/generate-pdf`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={styles.pdfBtn}
                                  title="View certified bank dossier PDF"
                                >
                                  <ExternalLink size={13} />
                                  <span>View PDF</span>
                                </a>

                                {/* Edit — open in property-values form for Admin anytime */}
                                <button
                                  type="button"
                                  onClick={() => router.push(`/property-values?edit=${encodeURIComponent(repId)}&admin=1`)}
                                  className={styles.secondaryBtn}
                                  style={{
                                    padding: '6px 12px',
                                    fontSize: '0.8rem',
                                    fontWeight: '700',
                                    color: '#2563EB',
                                    borderColor: 'rgba(37,99,235,0.4)',
                                    background: 'rgba(37,99,235,0.08)',
                                  }}
                                  title="Edit this valuation document anytime as Admin"
                                >
                                  <Pencil size={13} />
                                  <span>Edit</span>
                                </button>

                                {/* Send Back Access / Toggle Employee Edit */}
                                <button
                                  type="button"
                                  onClick={() => handleToggleEmployeeEdit(repId, Boolean(r.allow_employee_edit))}
                                  disabled={isUpdating}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    padding: '6px 10px',
                                    fontSize: '0.78rem',
                                    fontWeight: '600',
                                    borderRadius: '6px',
                                    cursor: isUpdating ? 'wait' : 'pointer',
                                    transition: 'all 0.15s ease',
                                    border: r.allow_employee_edit ? '1px solid rgba(239, 68, 68, 0.4)' : '1px solid rgba(245, 158, 11, 0.5)',
                                    background: r.allow_employee_edit ? 'rgba(239, 68, 68, 0.08)' : 'rgba(245, 158, 11, 0.12)',
                                    color: r.allow_employee_edit ? '#dc2626' : '#d97706',
                                  }}
                                  title={r.allow_employee_edit ? 'Click to lock / revoke employee edit access' : 'Send back edit access to employee for corrections'}
                                >
                                  {r.allow_employee_edit ? <Lock size={12} /> : <Unlock size={12} />}
                                  <span>{r.allow_employee_edit ? 'Revoke Access' : 'Grant Valuer Access'}</span>
                                </button>

                                {/* Status Action Dropdown */}
                                <select
                                  value={
                                    (r.status || '').toLowerCase().startsWith('others:')
                                      ? 'others'
                                      : (['approved', 'rejected', 'holded', 'disbursed_to_fi', 'under_query', 'others'].includes((r.status || '').toLowerCase())
                                          ? (r.status || '').toLowerCase()
                                          : '')
                                  }
                                  disabled={isUpdating}
                                  onChange={(e) => handleStatusSelectChange(repId, e.target.value)}
                                  title="Set report status"
                                  style={{
                                    padding: '6px 10px',
                                    borderRadius: '6px',
                                    border: '1px solid #cbd5e1',
                                    background: '#ffffff',
                                    color: '#0f172a',
                                    fontSize: '0.78rem',
                                    fontWeight: 600,
                                    cursor: isUpdating ? 'wait' : 'pointer',
                                  }}
                                >
                                  <option value="" disabled>Set Status...</option>
                                  <option value="approved">Approved</option>
                                  <option value="rejected">Rejected</option>
                                  <option value="holded">Holded</option>
                                  <option value="disbursed_to_fi">Disbursed to FI</option>
                                  <option value="under_query">Under Query</option>
                                  <option value="others">Others</option>
                                </select>

                                {/* Delete button */}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteReport(repId, r.report_number || repId)}
                                  disabled={isUpdating}
                                  className={styles.rejectBtn}
                                  title="Permanently delete this valuation report"
                                >
                                  <Trash2 size={14} />
                                  <span>Delete</span>
                                </button>

                                {/* Details / Quick View */}
                                <button
                                  type="button"
                                  onClick={() => setSelectedReport(r)}
                                  className={styles.secondaryBtn}
                                  style={{ padding: '6px 10px', fontSize: '0.8rem' }}
                                  title="Inspect complete valuation details"
                                >
                                  <Eye size={13} />
                                  <span>Details</span>
                                </button>

                                {/* Download ZIP */}
                                <button
                                  type="button"
                                  onClick={() => handleDownloadZip(r)}
                                  disabled={downloadingId === repId}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    padding: '6px 10px',
                                    fontSize: '0.78rem',
                                    fontWeight: '700',
                                    borderRadius: '6px',
                                    cursor: downloadingId === repId ? 'wait' : 'pointer',
                                    border: '1px solid rgba(161,120,25,0.5)',
                                    background: downloadingId === repId ? 'rgba(161,120,25,0.05)' : 'rgba(161,120,25,0.12)',
                                    color: '#a17819',
                                    transition: 'all 0.15s ease',
                                    whiteSpace: 'nowrap',
                                  }}
                                  title={`Download all files as ZIP (Case: ${r.case_id || r.report_number || repId})`}
                                >
                                  {downloadingId === repId
                                    ? <RefreshCw size={12} className="spin" />
                                    : <Download size={12} />
                                  }
                                  <span>{downloadingId === repId ? 'Zipping...' : 'Download ZIP'}</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
          <Footer />
        </div>
      </div>

      {/* DETAIL INSPECTION MODAL */}
      {selectedReport && (
        <div className={styles.modalOverlay} onClick={() => setSelectedReport(null)}>
          <div className={styles.modalBox} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <div className={styles.modalTitleGroup}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <KgnCrest size={24} />
                  <h3 className={styles.modalTitle}>
                    {selectedReport.report_number || `Report #${selectedReport.id}`}
                  </h3>
                  {getStatusBadge(selectedReport.status)}
                </div>
                <span className={styles.modalSub}>
                  Valuation Dossier Summary &bull; ID: {selectedReport.id}
                </span>
              </div>
              <button className={styles.closeIconBtn} onClick={() => setSelectedReport(null)}>
                <X size={20} />
              </button>
            </div>

            <div className={styles.modalBody}>
              <div className={styles.detailGrid}>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>Borrower / Customer Name</span>
                  <span className={styles.detailValue}>
                    {selectedReport.customer_name || selectedReport.institution_details?.applicant_name || 'N/A'}
                  </span>
                </div>

                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>Financing Institution</span>
                  <span className={styles.detailValue}>
                    {selectedReport.institution_details?.bank_name || 'N/A'}
                  </span>
                </div>

                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>Assigned Employee (Engineer)</span>
                  <span className={styles.detailValue}>
                    {getEmployeeInfo(selectedReport).name} ({getEmployeeInfo(selectedReport).role})
                  </span>
                </div>

                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>Loan Product / Application</span>
                  <span className={styles.detailValue}>
                    {selectedReport.institution_details?.product_loan_type || 'Property Valuation'}
                  </span>
                </div>

                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>Final Market Valuation</span>
                  <span className={styles.detailValue} style={{ color: '#D4B07A', fontSize: '1.1rem' }}>
                    {formatCurrency(selectedReport.final_valuation?.final_market_value || selectedReport.final_market_value || 0)}
                  </span>
                </div>

                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>Realizable / Distress Value</span>
                  <span className={styles.detailValue}>
                    {formatCurrency(selectedReport.final_valuation?.distress_value || selectedReport.final_valuation?.forced_sale_value || 0)}
                  </span>
                </div>

                <div className={styles.detailItem} style={{ gridColumn: 'span 2' }}>
                  <span className={styles.detailLabel}>Property Locality &amp; Address</span>
                  <span className={styles.detailValue} style={{ fontWeight: 500, fontSize: '0.9rem' }}>
                    {selectedReport.property_identification?.locality_name || 
                     selectedReport.property_identification?.plot_no_flat_no || 
                     'Address registered in valuation dossier'}
                  </span>
                </div>
              </div>
            </div>

            <div className={styles.modalFooter} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                {/* PDF button */}
                <a
                  href={`/api/valuations/${encodeURIComponent(selectedReport.id)}/generate-pdf`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.pdfBtn}
                >
                  <ExternalLink size={14} />
                  <span>Open Certified PDF</span>
                </a>

                {/* Edit document anytime as Admin */}
                <button
                  type="button"
                  onClick={() => router.push(`/property-values?edit=${encodeURIComponent(selectedReport.id)}&admin=1`)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 14px',
                    borderRadius: '6px',
                    background: '#2563eb',
                    border: '1px solid #1d4ed8',
                    color: '#ffffff',
                    fontSize: '0.85rem',
                    fontWeight: '700',
                    cursor: 'pointer',
                  }}
                  title="Edit this report as Admin"
                >
                  <Pencil size={14} />
                  <span>Edit Report</span>
                </button>
              </div>

              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                {/* Send back access / toggle employee edit */}
                <button
                  type="button"
                  onClick={() => handleToggleEmployeeEdit(selectedReport.id, Boolean(selectedReport.allow_employee_edit))}
                  disabled={updatingId === selectedReport.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 13px',
                    borderRadius: '6px',
                    border: selectedReport.allow_employee_edit ? '1px solid rgba(239, 68, 68, 0.4)' : '1px solid rgba(245, 158, 11, 0.5)',
                    background: selectedReport.allow_employee_edit ? 'rgba(239, 68, 68, 0.1)' : 'rgba(245, 158, 11, 0.12)',
                    color: selectedReport.allow_employee_edit ? '#dc2626' : '#d97706',
                    fontSize: '0.85rem',
                    fontWeight: '600',
                    cursor: 'pointer',
                  }}
                  title={selectedReport.allow_employee_edit ? 'Revoke employee edit access' : 'Send back edit access to valuer for corrections'}
                >
                  {selectedReport.allow_employee_edit ? <Lock size={14} /> : <Unlock size={14} />}
                  <span>{selectedReport.allow_employee_edit ? 'Revoke Valuer Access' : 'Grant Valuer Edit Access'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleUpdateStatus(selectedReport.id, 'rejected')}
                  disabled={updatingId === selectedReport.id || selectedReport.status === 'rejected'}
                  className={`${styles.rejectBtn} ${selectedReport.status === 'rejected' ? styles.actionBtnDisabled : ''}`}
                >
                  <X size={15} />
                  <span>Reject</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleUpdateStatus(selectedReport.id, 'approved')}
                  disabled={updatingId === selectedReport.id || selectedReport.status === 'approved'}
                  className={`${styles.approveBtn} ${selectedReport.status === 'approved' ? styles.actionBtnDisabled : ''}`}
                >
                  <Check size={15} />
                  <span>Approve Report</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <AdminPasswordModal
        isOpen={Boolean(deleteTarget)}
        title="Admin Approval Required"
        description={`Enter your admin password to permanently delete report "${deleteTarget?.label || ''}".`}
        confirmLabel="Verify & Delete"
        loading={deleting}
        error={deleteError}
        onConfirm={confirmDeleteWithPassword}
        onClose={() => !deleting && setDeleteTarget(null)}
      />

    </div>
  );
}

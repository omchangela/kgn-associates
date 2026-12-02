'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import styles from './ReportList.module.css';
import Sidebar from '@/components/sidebar/Sidebar';
import Header from '@/components/header/Header';
import Footer from '@/components/footer/Footer';
import {
  Search,
  Trash2,
  PlusCircle,
  RefreshCw,
  CheckCircle2,
  Clock,
  Lock,
  Unlock,
  Pencil,
  Inbox,
  Star,
  AlertTriangle,
  XCircle,
  FileText,
  ArrowLeft,
  MailOpen,
  X,
  Send,
  Paperclip,
  Download,
  ExternalLink,
  Check,
  PauseCircle,
  FileSpreadsheet,
  Calendar,
  Timer,
  Building2,
} from 'lucide-react';
import { propertyValuationAPI, apiRequest } from '@/services/api';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';

const STARRED_STORAGE_KEY = 'kgn_emp_starred_reports';
const READ_STORAGE_KEY = 'kgn_emp_read_reports';

const getReportCategory = (item) => {
  if (item._kind === 'allotment') {
    const s = (item.status || 'assigned').toLowerCase();
    if (s === 'accepted') return 'accepted';
    if (s === 'hold' || s === 'docs_requested') return 'hold';
    if (s === 'declined' || s === 'rejected') return 'rejected';
    return 'allotted';
  }
  const s = (item.status || 'draft').toLowerCase();
  if (item.allow_employee_edit || s === 'correction_needed') return 'correction';
  if (s === 'approved' || s === 'completed') return 'approved';
  if (s === 'rejected') return 'rejected';
  if (s === 'pending' || s === 'in_progress') return 'pending';
  return 'draft';
};

const formatDateShort = (dateStr) => {
  if (!dateStr) return 'Recent';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

const formatElapsedTimer = (startIso, nowMs) => {
  if (!startIso) return '00:00:00';
  const start = new Date(startIso).getTime();
  if (Number.isNaN(start)) return '00:00:00';
  const diffSec = Math.max(0, Math.floor((nowMs - start) / 1000));
  const days = Math.floor(diffSec / 86400);
  const hrs = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return days > 0
    ? `${days}d ${pad(hrs)}h ${pad(mins)}m ${pad(secs)}s`
    : `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
};

const ReportList = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [reports, setReports] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeFolder, setActiveFolder] = useState('all'); // all | allotted | accepted | hold | approved | correction | rejected | draft | starred
  const [selectedItem, setSelectedItem] = useState(null);
  const [starredIds, setStarredIds] = useState([]);
  const [readIds, setReadIds] = useState([]);

  // Filters: Bank Name, Branch Name, Date Range
  const [filterBank, setFilterBank] = useState('all');
  const [filterBranch, setFilterBranch] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [exportingExcel, setExportingExcel] = useState(false);

  // Live ticker for Accepted Cases timer & Holded Cases elapsed time
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Action modal for Decline / Request Docs (Hold)
  const [actionModal, setActionModal] = useState({
    open: false,
    type: '', // 'declined' | 'hold'
    item: null,
    note: '',
    holdUntil: '',
  });
  const [updatingAction, setUpdatingAction] = useState(false);

  const containerRef = useRef(null);

  useEffect(() => {
    try {
      const savedStars = JSON.parse(localStorage.getItem(STARRED_STORAGE_KEY) || '[]');
      const savedRead = JSON.parse(localStorage.getItem(READ_STORAGE_KEY) || '[]');
      if (Array.isArray(savedStars)) setStarredIds(savedStars);
      if (Array.isArray(savedRead)) setReadIds(savedRead);
    } catch (_) {}
  }, []);

  const toggleSidebar = () => setIsSidebarOpen((v) => !v);

  const fetchAllData = useCallback(async (query = '') => {
    setLoading(true);
    try {
      const [repData, assignRes] = await Promise.all([
        propertyValuationAPI.getAll(query ? `?search=${encodeURIComponent(query)}` : ''),
        apiRequest('/assignments').then((r) => r.json()).catch(() => ({ assignments: [] })),
      ]);
      setReports(repData?.results || []);
      setAssignments(assignRes?.assignments || []);
    } catch (err) {
      console.error('Error fetching inbox data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAllData('');
  }, [fetchAllData]);

  const toggleStar = (itemId, e) => {
    if (e) e.stopPropagation();
    setStarredIds((prev) => {
      const next = prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId];
      try {
        localStorage.setItem(STARRED_STORAGE_KEY, JSON.stringify(next));
      } catch (_) {}
      return next;
    });
  };

  const markAsRead = (itemId) => {
    setReadIds((prev) => {
      if (prev.includes(itemId)) return prev;
      const next = [...prev, itemId];
      try {
        localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(next));
      } catch (_) {}
      return next;
    });
  };

  const openMessage = (item) => {
    const itemId = item.id || item._id;
    markAsRead(itemId);
    setSelectedItem(item);
  };

  const handleSearch = (e) => {
    e.preventDefault();
    fetchAllData(search);
  };

  const handleAcceptAssignment = async (item, e) => {
    if (e) e.stopPropagation();
    setUpdatingAction(true);
    const acceptedAt = new Date().toISOString();
    try {
      const res = await apiRequest('/assignments', {
        method: 'PATCH',
        body: JSON.stringify({
          id: item.id,
          status: 'accepted',
          accepted_at: acceptedAt,
        }),
      });
      if (!res.ok) throw new Error('Failed to accept case');
      setAssignments((prev) =>
        prev.map((a) => (a.id === item.id ? { ...a, status: 'accepted', accepted_at: acceptedAt } : a))
      );
      if (selectedItem?.id === item.id) {
        setSelectedItem((prev) => ({ ...prev, status: 'accepted', accepted_at: acceptedAt }));
      }
    } catch (err) {
      alert(err.message || 'Could not accept case');
    } finally {
      setUpdatingAction(false);
    }
  };

  const submitActionModal = async (e) => {
    e.preventDefault();
    if (!actionModal.item) return;
    setUpdatingAction(true);
    const isHold = actionModal.type === 'hold';
    const nowIso = new Date().toISOString();
    try {
      const payload = {
        id: actionModal.item.id,
        status: isHold ? 'hold' : 'declined',
        action_note: actionModal.note,
        ...(isHold ? { hold_started_at: nowIso, hold_until: actionModal.holdUntil } : {}),
      };
      const res = await apiRequest('/assignments', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Failed to update case status');
      setAssignments((prev) =>
        prev.map((a) => (a.id === actionModal.item.id ? { ...a, ...payload } : a))
      );
      if (selectedItem?.id === actionModal.item.id) {
        setSelectedItem((prev) => ({ ...prev, ...payload }));
      }
      setActionModal({ open: false, type: '', item: null, note: '', holdUntil: '' });
    } catch (err) {
      alert(err.message || 'Update failed');
    } finally {
      setUpdatingAction(false);
    }
  };

  const handleDelete = async (id, e) => {
    if (e) e.stopPropagation();
    if (!window.confirm('Are you sure you want to delete this valuation draft?')) return;
    try {
      await propertyValuationAPI.delete(id);
      setReports((prev) => prev.filter((r) => r.id !== id && r._id !== id));
      if (selectedItem && (selectedItem.id === id || selectedItem._id === id)) {
        setSelectedItem(null);
      }
      alert('Draft deleted successfully');
    } catch (err) {
      alert(`Failed to delete: ${err.message}`);
    }
  };

  const openPdfInNewTab = (pdfUrl, title) => {
    if (!pdfUrl) return;
    const win = window.open();
    if (win) {
      win.document.write(
        `<iframe src="${pdfUrl}" style="border:0;width:100%;height:100vh;" title="${title || 'Case PDF'}"></iframe>`
      );
    }
  };

  // Merge allotted cases + submitted/draft reports into unified inbox list
  const allInboxItems = useMemo(() => {
    const taggedAssigns = (assignments || []).map((a) => ({
      ...a,
      _kind: 'allotment',
      _sortTime: new Date(a.updated_at || a.created_at || 0).getTime(),
    }));
    const taggedReports = (reports || []).map((r) => ({
      ...r,
      _kind: 'report',
      _sortTime: new Date(r.updated_at || r.created_at || 0).getTime(),
    }));
    return [...taggedAssigns, ...taggedReports].sort((a, b) => b._sortTime - a._sortTime);
  }, [assignments, reports]);

  // Unique Bank & Branch filter options
  const { bankOptions, branchOptions } = useMemo(() => {
    const banks = new Set();
    const branches = new Set();
    allInboxItems.forEach((item) => {
      const inst = item.institution_details || item.institutionDetails || {};
      const bank = (item._kind === 'allotment' ? item.bank_name : inst.bank_name) || '';
      const branch = (item._kind === 'allotment' ? item.branch_name : inst.branch_name) || '';
      if (bank.trim()) banks.add(bank.trim());
      if (branch.trim()) branches.add(branch.trim());
    });
    return {
      bankOptions: Array.from(banks).sort(),
      branchOptions: Array.from(branches).sort(),
    };
  }, [allInboxItems]);

  const counts = useMemo(() => {
    const res = {
      all: allInboxItems.length,
      allotted: 0,
      unreadAllotted: 0,
      accepted: 0,
      hold: 0,
      approved: 0,
      unreadApproved: 0,
      correction: 0,
      rejected: 0,
      draft: 0,
      starred: 0,
    };
    allInboxItems.forEach((item) => {
      const itemId = item.id || item._id;
      const cat = getReportCategory(item);
      if (cat === 'allotted') {
        res.allotted += 1;
        if (!readIds.includes(itemId)) res.unreadAllotted += 1;
      } else if (cat === 'accepted') res.accepted += 1;
      else if (cat === 'hold') res.hold += 1;
      else if (cat === 'approved') {
        res.approved += 1;
        if (!readIds.includes(itemId)) res.unreadApproved += 1;
      } else if (cat === 'correction') res.correction += 1;
      else if (cat === 'rejected') res.rejected += 1;
      else if (cat === 'draft') res.draft += 1;
      if (starredIds.includes(itemId)) res.starred += 1;
    });
    return res;
  }, [allInboxItems, starredIds, readIds]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allInboxItems.filter((item) => {
      const itemId = item.id || item._id;
      const cat = getReportCategory(item);

      const matchesFolder =
        activeFolder === 'all' ||
        (activeFolder === 'starred' && starredIds.includes(itemId)) ||
        activeFolder === cat;

      if (!matchesFolder) return false;

      const inst = item.institution_details || item.institutionDetails || {};
      const itemBank = ((item._kind === 'allotment' ? item.bank_name : inst.bank_name) || '').trim();
      const itemBranch = ((item._kind === 'allotment' ? item.branch_name : inst.branch_name) || '').trim();

      if (filterBank !== 'all' && itemBank.toLowerCase() !== filterBank.toLowerCase()) return false;
      if (filterBranch !== 'all' && itemBranch.toLowerCase() !== filterBranch.toLowerCase()) return false;

      if (fromDate || toDate) {
        const rawDate =
          item._kind === 'allotment'
            ? item.created_at
            : inst.date_of_report || item.final_valuation?.report_date || item.created_at || item.updated_at;
        const parsed = rawDate ? new Date(rawDate) : null;
        if (!parsed || Number.isNaN(parsed.getTime())) return false;
        const ymd = parsed.toISOString().slice(0, 10);
        if (fromDate && ymd < fromDate) return false;
        if (toDate && ymd > toDate) return false;
      }

      if (!q) return true;

      if (item._kind === 'allotment') {
        const hay = [
          item.kgn_case_id,
          item.case_id,
          item.applicant_name,
          item.contact_number,
          item.bank_name,
          item.branch_name,
          item.property_address,
          item.pdf_name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      }

      const prop = item.property_identification || item.propertyIdentification || {};
      const haystack = [
        item.report_number,
        item.customer_name,
        inst.applicant_name,
        inst.bank_name,
        inst.branch_name,
        prop.locality_name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [allInboxItems, activeFolder, starredIds, search, filterBank, filterBranch, fromDate, toDate]);

  const handleExportExcel = async () => {
    if (filteredItems.length === 0) {
      alert('No reports/cases match the selected filters.');
      return;
    }
    setExportingExcel(true);
    try {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Technical Reports');

      const columns = [
        { header: 'S.NO:', key: 'sno', width: 8 },
        { header: 'REPORT DATE', key: 'report_date', width: 15 },
        { header: 'INSTITUTION NAME', key: 'institution_name', width: 20 },
        { header: 'BANK NAME', key: 'bank_name', width: 24 },
        { header: 'TYPE OF CASE', key: 'type_of_case', width: 15 },
        { header: 'BRANCH NAME', key: 'branch_name', width: 18 },
        { header: 'CASE ID', key: 'case_id', width: 22 },
        { header: 'NAME OF THE APPLICANT', key: 'applicant_name', width: 26 },
        { header: 'CONTACT', key: 'contact', width: 18 },
        { header: 'PROPERTY ADDRESS', key: 'property_address', width: 45 },
        { header: 'DISTANCE FROM BRANCH', key: 'distance_from_branch', width: 18 },
        { header: 'BILL Amount', key: 'bill_amount', width: 16 },
        { header: 'FILE STATUS', key: 'file_status', width: 18 },
        { header: 'SITE ENGINEER PAYMENT STATUS', key: 'payment_status', width: 24 },
        { header: 'PAYMENT MODE', key: 'payment_mode', width: 16 },
        { header: 'PAYMENT REFERENCE NUMBER', key: 'payment_ref', width: 24 },
      ];
      sheet.columns = columns;

      const headerRow = sheet.getRow(1);
      headerRow.height = 28;
      headerRow.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } };
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF000000' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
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

      const fmtDate = (raw) => {
        if (!raw) return '';
        const d = new Date(raw);
        if (Number.isNaN(d.getTime())) return String(raw);
        return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
      };

      filteredItems.forEach((item, idx) => {
        const isAllot = item._kind === 'allotment';
        const inst = item.institution_details || item.institutionDetails || {};
        const prop = item.property_identification || item.propertyIdentification || {};
        const chars = item.property_characteristics || item.propertyCharacteristics || {};
        const finalVal = item.final_valuation || item.finalValuation || {};

        const rawDate = isAllot
          ? item.created_at
          : inst.date_of_report || finalVal.report_date || item.created_at || item.updated_at;
        const statusLower = (item.status || 'draft').toLowerCase();
        const fileStatus =
          statusLower === 'approved' || statusLower === 'completed'
            ? 'CLOSED'
            : statusLower.replace(/_/g, ' ').toUpperCase();

        const row = sheet.addRow({
          sno: idx + 1,
          report_date: fmtDate(rawDate),
          institution_name: isAllot
            ? 'KGN ASSOCIATES'
            : (inst.vendor_engineer_institution_name || 'KGN ASSOCIATES').toUpperCase(),
          bank_name: ((isAllot ? item.bank_name : inst.bank_name) || '').toUpperCase(),
          type_of_case: '',
          branch_name: ((isAllot ? item.branch_name : inst.branch_name) || '').toUpperCase(),
          case_id: isAllot
            ? item.kgn_case_id || item.case_id || ''
            : item.report_number || inst.loan_application_id || '',
          applicant_name: ((isAllot ? item.applicant_name : inst.applicant_name || item.customer_name) || '').toUpperCase(),
          contact: isAllot
            ? item.contact_number || ''
            : inst.applicant_contact_number || inst.contact_number || '',
          property_address: (
            isAllot
              ? item.property_address || ''
              : prop.address_as_per_actual_site || prop.address_as_per_documents || prop.locality_name || ''
          ).toUpperCase(),
          distance_from_branch: chars.distance_from_branch_km || '',
          bill_amount: finalVal.final_market_value || item.final_market_value || '',
          file_status: fileStatus,
          payment_status: '',
          payment_mode: '',
          payment_ref: '',
        });

        row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
          cell.alignment = {
            vertical: 'middle',
            horizontal: colNumber === 10 ? 'left' : 'center',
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
        fromDate || toDate
          ? `${fromDate || 'start'}_to_${toDate || 'end'}`
          : new Date().toISOString().slice(0, 10);
      saveAs(blob, `Technical_Reports_${dateTag}.xlsx`);
    } catch (err) {
      console.error('Excel export failed:', err);
      alert('Excel export failed.');
    } finally {
      setExportingExcel(false);
    }
  };

  const renderStatusPill = (category) => {
    switch (category) {
      case 'allotted':
        return <span className={`${styles.gmailLabelPill} ${styles.pillPending}`}>Allotted</span>;
      case 'accepted':
        return <span className={`${styles.gmailLabelPill} ${styles.pillApproved}`}>Accepted</span>;
      case 'hold':
        return <span className={`${styles.gmailLabelPill} ${styles.pillCorrection}`}>On Hold / Docs</span>;
      case 'approved':
        return <span className={`${styles.gmailLabelPill} ${styles.pillApproved}`}>Approved</span>;
      case 'correction':
        return <span className={`${styles.gmailLabelPill} ${styles.pillCorrection}`}>Correction</span>;
      case 'rejected':
        return <span className={`${styles.gmailLabelPill} ${styles.pillRejected}`}>Declined</span>;
      case 'pending':
        return <span className={`${styles.gmailLabelPill} ${styles.pillPending}`}>Under Review</span>;
      default:
        return <span className={`${styles.gmailLabelPill} ${styles.pillDraft}`}>Draft</span>;
    }
  };

  return (
    <div className={styles.layoutWrapper} ref={containerRef}>
      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

      <div className={styles.rightSide}>
        <Header onMenuToggle={toggleSidebar} />

        <main className={styles.mainScrollArea}>
          <div className={styles.fullScreenInboxWrap}>
            {/* ── Gmail Inbox Shell ── */}
            <div className={styles.gmailShell}>
              {/* Top Search & Filter Toolbar */}
              <div className={styles.gmailTopBar} style={{ gap: '10px' }}>
                <form onSubmit={handleSearch} className={styles.gmailSearchBox} style={{ minWidth: '210px' }}>
                  <Search className={styles.gmailSearchIcon} size={17} />
                  <input
                    type="text"
                    placeholder="Search Technical Reports..."
                    className={styles.gmailSearchInput}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        fetchAllData('');
                      }}
                      style={{
                        position: 'absolute',
                        right: '12px',
                        background: 'transparent',
                        border: 'none',
                        color: '#5f6368',
                        cursor: 'pointer',
                        display: 'flex',
                      }}
                      title="Clear search"
                    >
                      <X size={16} />
                    </button>
                  )}
                </form>

                {/* Bank, Branch & Date Filters + Excel Export */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '5px 9px' }}>
                    <Building2 size={14} style={{ color: '#64748b' }} />
                    <select
                      value={filterBank}
                      onChange={(e) => setFilterBank(e.target.value)}
                      style={{ border: 'none', background: 'transparent', fontSize: '0.8rem', color: '#0f172a', outline: 'none', maxWidth: '140px' }}
                      title="Filter by Bank Name"
                    >
                      <option value="all">All Banks</option>
                      {bankOptions.map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </div>

                  <select
                    value={filterBranch}
                    onChange={(e) => setFilterBranch(e.target.value)}
                    style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', fontSize: '0.8rem', color: '#0f172a', outline: 'none', maxWidth: '140px' }}
                    title="Filter by Branch Name"
                  >
                    <option value="all">All Branches</option>
                    {branchOptions.map((br) => (
                      <option key={br} value={br}>{br}</option>
                    ))}
                  </select>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '5px 8px' }}>
                    <Calendar size={13} style={{ color: '#64748b' }} />
                    <input
                      type="date"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      style={{ border: 'none', background: 'transparent', fontSize: '0.78rem', color: '#0f172a', outline: 'none' }}
                      title="From Date"
                    />
                    <span style={{ fontSize: '0.74rem', color: '#94a3b8' }}>to</span>
                    <input
                      type="date"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      style={{ border: 'none', background: 'transparent', fontSize: '0.78rem', color: '#0f172a', outline: 'none' }}
                      title="To Date"
                    />
                    {(fromDate || toDate || filterBank !== 'all' || filterBranch !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setFromDate('');
                          setToDate('');
                          setFilterBank('all');
                          setFilterBranch('all');
                        }}
                        style={{ border: 'none', background: 'transparent', color: '#64748b', cursor: 'pointer', display: 'flex', padding: 0 }}
                        title="Reset filters"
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
                      gap: '5px',
                      padding: '7px 12px',
                      borderRadius: '8px',
                      border: '1px solid rgba(21, 128, 61, 0.4)',
                      background: 'rgba(22, 163, 74, 0.12)',
                      color: '#15803d',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: exportingExcel ? 'wait' : 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                    title="Export filtered Technical Reports to Excel"
                  >
                    <FileSpreadsheet size={14} />
                    <span>{exportingExcel ? 'Exporting...' : 'Excel'}</span>
                  </button>

                  <button
                    type="button"
                    className={styles.gmailIconBtn}
                    onClick={() => fetchAllData(search)}
                    title="Refresh Inbox"
                  >
                    <RefreshCw size={17} />
                  </button>
                </div>
              </div>

              {/* Body: Left Folders + Main List / Reading Pane */}
              <div className={styles.gmailBody}>
                {/* Left Folder Rail */}
                <aside className={styles.gmailSidebar}>
                  <Link href="/property-values" className={styles.gmailComposeBtn}>
                    <PlusCircle size={18} />
                    <span>New Valuation</span>
                  </Link>

                  <button
                    type="button"
                    className={`${styles.gmailNavItem} ${activeFolder === 'all' ? styles.gmailNavItemActive : ''}`}
                    onClick={() => { setActiveFolder('all'); setSelectedItem(null); }}
                  >
                    <span className={styles.gmailNavLeft}>
                      <Inbox size={16} />
                      <span>Inbox</span>
                    </span>
                    <span className={styles.gmailNavCount}>{counts.all}</span>
                  </button>

                  <button
                    type="button"
                    className={`${styles.gmailNavItem} ${activeFolder === 'allotted' ? styles.gmailNavItemActive : ''}`}
                    onClick={() => { setActiveFolder('allotted'); setSelectedItem(null); }}
                  >
                    <span className={styles.gmailNavLeft}>
                      <Send size={16} style={{ color: '#1d4ed8' }} />
                      <span>Allotted Cases</span>
                    </span>
                    <span
                      className={styles.gmailNavCount}
                      style={{
                        background: counts.unreadAllotted > 0 ? '#1d4ed8' : 'transparent',
                        color: counts.unreadAllotted > 0 ? '#ffffff' : 'inherit',
                      }}
                    >
                      {counts.unreadAllotted > 0 ? `${counts.unreadAllotted} new` : counts.allotted}
                    </span>
                  </button>

                  <button
                    type="button"
                    className={`${styles.gmailNavItem} ${activeFolder === 'accepted' ? styles.gmailNavItemActive : ''}`}
                    onClick={() => { setActiveFolder('accepted'); setSelectedItem(null); }}
                  >
                    <span className={styles.gmailNavLeft}>
                      <Timer size={16} style={{ color: '#059669' }} />
                      <span>Accepted Cases</span>
                    </span>
                    <span className={styles.gmailNavCount}>{counts.accepted}</span>
                  </button>

                  <button
                    type="button"
                    className={`${styles.gmailNavItem} ${activeFolder === 'hold' ? styles.gmailNavItemActive : ''}`}
                    onClick={() => { setActiveFolder('hold'); setSelectedItem(null); }}
                  >
                    <span className={styles.gmailNavLeft}>
                      <PauseCircle size={16} style={{ color: '#d97706' }} />
                      <span>Holded Cases</span>
                    </span>
                    <span className={styles.gmailNavCount}>{counts.hold}</span>
                  </button>

                  <button
                    type="button"
                    className={`${styles.gmailNavItem} ${activeFolder === 'approved' ? styles.gmailNavItemActive : ''}`}
                    onClick={() => { setActiveFolder('approved'); setSelectedItem(null); }}
                  >
                    <span className={styles.gmailNavLeft}>
                      <CheckCircle2 size={16} style={{ color: '#15803d' }} />
                      <span>Approved</span>
                    </span>
                    <span
                      className={styles.gmailNavCount}
                      style={{
                        background: counts.unreadApproved > 0 ? '#15803d' : 'transparent',
                        color: counts.unreadApproved > 0 ? '#ffffff' : 'inherit',
                      }}
                    >
                      {counts.unreadApproved > 0 ? `${counts.unreadApproved} new` : counts.approved}
                    </span>
                  </button>

                  <button
                    type="button"
                    className={`${styles.gmailNavItem} ${activeFolder === 'correction' ? styles.gmailNavItemActive : ''}`}
                    onClick={() => { setActiveFolder('correction'); setSelectedItem(null); }}
                  >
                    <span className={styles.gmailNavLeft}>
                      <AlertTriangle size={16} style={{ color: '#b45309' }} />
                      <span>Corrections</span>
                    </span>
                    <span className={styles.gmailNavCount}>{counts.correction}</span>
                  </button>

                  <button
                    type="button"
                    className={`${styles.gmailNavItem} ${activeFolder === 'rejected' ? styles.gmailNavItemActive : ''}`}
                    onClick={() => { setActiveFolder('rejected'); setSelectedItem(null); }}
                  >
                    <span className={styles.gmailNavLeft}>
                      <XCircle size={16} style={{ color: '#b91c1c' }} />
                      <span>Declined / Rejected</span>
                    </span>
                    <span className={styles.gmailNavCount}>{counts.rejected}</span>
                  </button>

                  <button
                    type="button"
                    className={`${styles.gmailNavItem} ${activeFolder === 'draft' ? styles.gmailNavItemActive : ''}`}
                    onClick={() => { setActiveFolder('draft'); setSelectedItem(null); }}
                  >
                    <span className={styles.gmailNavLeft}>
                      <FileText size={16} />
                      <span>Drafts</span>
                    </span>
                    <span className={styles.gmailNavCount}>{counts.draft}</span>
                  </button>

                  <button
                    type="button"
                    className={`${styles.gmailNavItem} ${activeFolder === 'starred' ? styles.gmailNavItemActive : ''}`}
                    onClick={() => { setActiveFolder('starred'); setSelectedItem(null); }}
                  >
                    <span className={styles.gmailNavLeft}>
                      <Star size={16} style={{ color: '#eab308' }} />
                      <span>Starred</span>
                    </span>
                    <span className={styles.gmailNavCount}>{counts.starred}</span>
                  </button>
                </aside>

                {/* Main Content Area */}
                <div className={styles.gmailMainPane}>
                  {selectedItem ? (
                    selectedItem._kind === 'allotment' ? (
                      /* ── Allotted Case Reading View (Accept / Decline / Request Docs + PDFs) ── */
                      (() => {
                        const a = selectedItem;
                        const cat = getReportCategory(a);
                        const isStarred = starredIds.includes(a.id);
                        return (
                          <div className={styles.gmailReader}>
                            <div className={styles.gmailReaderToolbar}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <button
                                  type="button"
                                  className={styles.gmailBackBtn}
                                  onClick={() => setSelectedItem(null)}
                                >
                                  <ArrowLeft size={15} />
                                  <span>Back to Inbox</span>
                                </button>
                                <button
                                  type="button"
                                  className={`${styles.gmailStarBtn} ${isStarred ? styles.gmailStarBtnActive : ''}`}
                                  onClick={(e) => toggleStar(a.id, e)}
                                >
                                  <Star size={18} fill={isStarred ? '#eab308' : 'none'} />
                                </button>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                {cat !== 'accepted' && (
                                  <button
                                    type="button"
                                    disabled={updatingAction}
                                    onClick={(e) => handleAcceptAssignment(a, e)}
                                    className={styles.actionBtn}
                                    style={{ background: '#15803d', color: '#fff', borderColor: '#15803d' }}
                                  >
                                    <Check size={14} />
                                    <span>Accept</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  disabled={updatingAction}
                                  onClick={() =>
                                    setActionModal({ open: true, type: 'hold', item: a, note: '', holdUntil: '' })
                                  }
                                  className={styles.actionBtn}
                                  style={{ background: '#fef3c7', color: '#92400e', borderColor: '#f59e0b' }}
                                >
                                  <PauseCircle size={14} />
                                  <span>Request Docs / Hold</span>
                                </button>

                                {cat !== 'rejected' && (
                                  <button
                                    type="button"
                                    disabled={updatingAction}
                                    onClick={() =>
                                      setActionModal({ open: true, type: 'declined', item: a, note: '', holdUntil: '' })
                                    }
                                    className={styles.actionBtn}
                                    style={{ background: '#fee2e2', color: '#b91c1c', borderColor: '#fca5a5' }}
                                  >
                                    <X size={14} />
                                    <span>Decline</span>
                                  </button>
                                )}

                                <Link
                                  href={`/property-values?${new URLSearchParams({
                                    ...(a.kgn_case_id ? { kgn_case_id: a.kgn_case_id } : {}),
                                    ...(a.case_id ? { case_id: a.case_id } : {}),
                                    ...(a.applicant_name ? { applicant: a.applicant_name } : {}),
                                    ...(a.contact_number ? { contact: a.contact_number } : {}),
                                    ...(a.bank_name ? { bank: a.bank_name } : {}),
                                    ...(a.branch_name ? { branch: a.branch_name } : {}),
                                    ...(a.property_address ? { address: a.property_address } : {}),
                                  }).toString()}`}
                                  className={styles.actionBtn}
                                  style={{ background: '#0b57d0', color: '#ffffff', borderColor: '#0b57d0' }}
                                >
                                  <PlusCircle size={14} />
                                  <span>Start Valuation Form</span>
                                </Link>
                              </div>
                            </div>

                            <h2 className={styles.gmailReaderSubject}>
                              <span>Allotted Case: {a.applicant_name || 'Valuation Case'}</span>
                              {a.kgn_case_id && (
                                <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#5f6368' }}>
                                  ({a.kgn_case_id})
                                </span>
                              )}
                              {renderStatusPill(cat)}
                            </h2>

                            {/* Live Timer Banner if Accepted */}
                            {cat === 'accepted' && (
                              <div
                                className={styles.gmailStatusBanner}
                                style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46' }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                  <Timer size={20} />
                                  <div>
                                    <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                                      Accepted — Active Timer: {formatElapsedTimer(a.accepted_at || a.updated_at, nowMs)}
                                    </div>
                                    <div style={{ fontSize: '0.8rem' }}>
                                      Accepted on {new Date(a.accepted_at || a.updated_at).toLocaleString('en-IN')}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Holded / Request Docs Banner */}
                            {cat === 'hold' && (
                              <div
                                className={styles.gmailStatusBanner}
                                style={{ background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e' }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                  <PauseCircle size={20} />
                                  <div>
                                    <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                                      On Hold / Documents Requested
                                    </div>
                                    <div style={{ fontSize: '0.82rem' }}>
                                      Hold Date: {a.hold_started_at ? new Date(a.hold_started_at).toLocaleString('en-IN') : 'Recent'}
                                      {a.hold_until ? ` • Time Period / Until: ${a.hold_until}` : ''}
                                      {a.action_note ? ` • Note: ${a.action_note}` : ''}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Declined Banner */}
                            {cat === 'rejected' && (
                              <div
                                className={styles.gmailStatusBanner}
                                style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b' }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                  <XCircle size={20} />
                                  <div>
                                    <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Case Declined</div>
                                    <div style={{ fontSize: '0.82rem' }}>{a.action_note || 'Declined by engineer.'}</div>
                                  </div>
                                </div>
                              </div>
                            )}

                            <div className={styles.gmailSenderCard}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <div className={styles.gmailAvatar}>KA</div>
                                <div>
                                  <div style={{ fontWeight: 700, fontSize: '0.92rem', color: '#1f1f1f' }}>
                                    KGN Associates Admin{' '}
                                    <span style={{ fontWeight: 400, color: '#5f6368', fontSize: '0.82rem' }}>
                                      &lt;admin@kgnassociates.com&gt;
                                    </span>
                                  </div>
                                  <div style={{ fontSize: '0.78rem', color: '#5f6368' }}>
                                    to me &bull; Allotted {formatDateShort(a.created_at)}
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div
                              className={styles.gmailStatusBanner}
                              style={{ background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e40af' }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <Send size={20} />
                                <div>
                                  <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                                    Admin Instructions
                                  </div>
                                  <div style={{ fontSize: '0.82rem' }}>
                                    {a.notes || 'Please inspect this property and submit the valuation report.'}
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className={styles.gmailSummaryGrid}>
                              <div className={styles.gmailSummaryItem}>
                                <span className={styles.gmailSummaryLabel}>KGN Case ID</span>
                                <span className={styles.gmailSummaryValue} style={{ color: '#0b57d0' }}>{a.kgn_case_id || '—'}</span>
                              </div>
                              <div className={styles.gmailSummaryItem}>
                                <span className={styles.gmailSummaryLabel}>Bank Case ID</span>
                                <span className={styles.gmailSummaryValue}>{a.case_id || '—'}</span>
                              </div>
                              <div className={styles.gmailSummaryItem}>
                                <span className={styles.gmailSummaryLabel}>Applicant Name</span>
                                <span className={styles.gmailSummaryValue}>{a.applicant_name || '—'}</span>
                              </div>
                              <div className={styles.gmailSummaryItem}>
                                <span className={styles.gmailSummaryLabel}>Contact Number</span>
                                <span className={styles.gmailSummaryValue}>{a.contact_number || '—'}</span>
                              </div>
                              <div className={styles.gmailSummaryItem}>
                                <span className={styles.gmailSummaryLabel}>Bank &amp; Branch</span>
                                <span className={styles.gmailSummaryValue}>
                                  {a.bank_name || '—'} {a.branch_name ? `(${a.branch_name})` : ''}
                                </span>
                              </div>
                              <div className={styles.gmailSummaryItem} style={{ gridColumn: '1 / -1' }}>
                                <span className={styles.gmailSummaryLabel}>Property Address</span>
                                <span className={styles.gmailSummaryValue}>{a.property_address || '—'}</span>
                              </div>
                            </div>

                            {/* Attached PDFs / Images Section */}
                            {(() => {
                              const attList = Array.isArray(a.attachments) && a.attachments.length > 0
                                ? a.attachments
                                : (a.pdf_url ? [{ title: a.pdf_name || 'Document.pdf', file_name: a.pdf_name || 'Document.pdf', file_url: a.pdf_url, mime_type: 'application/pdf' }] : []);
                              if (attList.length === 0) return null;
                              return (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                  {attList.map((att, idx) => {
                                    const isImg = (att.mime_type || '').startsWith('image/') || (att.file_url || '').startsWith('data:image/');
                                    return (
                                      <div
                                        key={idx}
                                        style={{
                                          border: '1px solid #cbd5e1',
                                          borderRadius: '12px',
                                          overflow: 'hidden',
                                          background: '#ffffff',
                                        }}
                                      >
                                        <div
                                          style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            padding: '12px 16px',
                                            background: '#f8fafc',
                                            borderBottom: '1px solid #e2e8f0',
                                            flexWrap: 'wrap',
                                            gap: '10px',
                                          }}
                                        >
                                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, color: '#0f172a', fontSize: '0.9rem' }}>
                                            <Paperclip size={16} style={{ color: '#0b57d0' }} />
                                            <span>{att.title || att.file_name || `Attachment ${idx + 1}`}</span>
                                          </div>
                                          <div style={{ display: 'flex', gap: '8px' }}>
                                            <button
                                              type="button"
                                              onClick={() => openPdfInNewTab(att.file_url, att.title || att.file_name)}
                                              className={styles.actionBtn}
                                            >
                                              <ExternalLink size={14} />
                                              <span>Open Fullscreen</span>
                                            </button>
                                            <a
                                              href={att.file_url}
                                              download={att.file_name || 'case_document.pdf'}
                                              className={styles.actionBtn}
                                              style={{ background: '#0b57d0', color: '#fff', borderColor: '#0b57d0' }}
                                            >
                                              <Download size={14} />
                                              <span>Download</span>
                                            </a>
                                          </div>
                                        </div>
                                        {isImg ? (
                                          <div style={{ padding: '12px', textAlign: 'center', background: '#f8fafc' }}>
                                            <img
                                              src={att.file_url}
                                              alt={att.title || att.file_name}
                                              style={{ maxWidth: '100%', maxHeight: '480px', borderRadius: '8px', objectFit: 'contain' }}
                                            />
                                          </div>
                                        ) : (
                                          <iframe
                                            src={att.file_url}
                                            title={att.title || att.file_name || 'Attached Case PDF'}
                                            style={{ width: '100%', height: '500px', border: 'none', display: 'block' }}
                                          />
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              );
                            })()}
                          </div>
                        );
                      })()
                    ) : (
                      /* ── Valuation Report Reading View ── */
                      (() => {
                        const repId = selectedItem.id || selectedItem._id;
                        const cat = getReportCategory(selectedItem);
                        const inst = selectedItem.institution_details || selectedItem.institutionDetails || {};
                        const prop = selectedItem.property_identification || selectedItem.propertyIdentification || {};
                        const finalVal = selectedItem.final_valuation || selectedItem.finalValuation || {};
                        const applicant = selectedItem.customer_name || inst.applicant_name || 'Valuation Case';
                        const refNo = selectedItem.report_number || `KGN-2026-${String(repId).slice(-4)}`;
                        const marketVal = finalVal.final_market_value
                          ? `₹${Number(finalVal.final_market_value).toLocaleString('en-IN')}`
                          : '—';
                        const isStarred = starredIds.includes(repId);
                        const canEdit = cat === 'correction' || cat === 'draft';

                        return (
                          <div className={styles.gmailReader}>
                            <div className={styles.gmailReaderToolbar}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <button
                                  type="button"
                                  className={styles.gmailBackBtn}
                                  onClick={() => setSelectedItem(null)}
                                >
                                  <ArrowLeft size={15} />
                                  <span>Back to Inbox</span>
                                </button>
                                <button
                                  type="button"
                                  className={`${styles.gmailStarBtn} ${isStarred ? styles.gmailStarBtnActive : ''}`}
                                  onClick={(e) => toggleStar(repId, e)}
                                >
                                  <Star size={18} fill={isStarred ? '#eab308' : 'none'} />
                                </button>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                {cat === 'approved' && (
                                  <>
                                    <a
                                      href={`/api/valuations/${encodeURIComponent(repId)}/generate-pdf`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className={styles.actionBtn}
                                    >
                                      <ExternalLink size={14} />
                                      <span>View PDF</span>
                                    </a>
                                    <a
                                      href={`/api/valuations/${encodeURIComponent(repId)}/generate-pdf?download=1`}
                                      download={`${refNo}.pdf`}
                                      className={styles.actionBtn}
                                      style={{ background: '#15803d', color: '#ffffff', borderColor: '#15803d' }}
                                    >
                                      <Download size={14} />
                                      <span>Download PDF</span>
                                    </a>
                                  </>
                                )}
                                {canEdit ? (
                                  <Link
                                    href={`/property-values?edit=${encodeURIComponent(repId)}`}
                                    className={styles.actionBtn}
                                    style={{ background: '#0b57d0', color: '#ffffff', borderColor: '#0b57d0' }}
                                  >
                                    <Pencil size={14} />
                                    <span>{cat === 'correction' ? 'Edit Correction' : 'Continue Editing'}</span>
                                  </Link>
                                ) : (
                                  <span
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '5px',
                                      padding: '6px 12px',
                                      borderRadius: '8px',
                                      background: '#f1f5f9',
                                      color: '#475569',
                                      fontSize: '0.8rem',
                                      fontWeight: 600,
                                    }}
                                  >
                                    <Lock size={13} />
                                    <span>Locked</span>
                                  </span>
                                )}

                                {cat === 'draft' && (
                                  <button
                                    type="button"
                                    className={`${styles.actionBtn} ${styles.deleteBtn}`}
                                    onClick={(e) => handleDelete(repId, e)}
                                  >
                                    <Trash2 size={14} />
                                    <span>Delete</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            <h2 className={styles.gmailReaderSubject}>
                              <span>Valuation Report: {applicant}</span>
                              <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#5f6368' }}>
                                ({refNo})
                              </span>
                              {renderStatusPill(cat)}
                            </h2>

                            <div className={styles.gmailSenderCard}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <div className={styles.gmailAvatar}>{cat === 'draft' ? 'ME' : 'KA'}</div>
                                <div>
                                  <div style={{ fontWeight: 700, fontSize: '0.92rem', color: '#1f1f1f' }}>
                                    {cat === 'draft' ? 'My Draft' : 'KGN Associates Admin'}{' '}
                                    <span style={{ fontWeight: 400, color: '#5f6368', fontSize: '0.82rem' }}>
                                      &lt;admin@kgnassociates.com&gt;
                                    </span>
                                  </div>
                                  <div style={{ fontSize: '0.78rem', color: '#5f6368' }}>
                                    to me &bull; Updated {formatDateShort(selectedItem.updated_at || selectedItem.created_at)}
                                  </div>
                                </div>
                              </div>
                            </div>

                            {cat === 'approved' && (
                              <div
                                className={styles.gmailStatusBanner}
                                style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', color: '#166534' }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                  <CheckCircle2 size={20} />
                                  <div>
                                    <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Approved by Admin</div>
                                    <div style={{ fontSize: '0.82rem' }}>
                                      This valuation dossier has been reviewed, verified, and approved. Download your certified PDF.
                                    </div>
                                  </div>
                                </div>
                                <a
                                  href={`/api/valuations/${encodeURIComponent(repId)}/generate-pdf?download=1`}
                                  download={`${refNo}.pdf`}
                                  className={styles.actionBtn}
                                  style={{ background: '#15803d', color: '#ffffff', borderColor: '#15803d', whiteSpace: 'nowrap' }}
                                >
                                  <Download size={14} />
                                  <span>Download PDF</span>
                                </a>
                              </div>
                            )}

                            {cat === 'correction' && (
                              <div
                                className={styles.gmailStatusBanner}
                                style={{ background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e' }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                  <Unlock size={20} />
                                  <div>
                                    <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Correction Access Granted</div>
                                    <div style={{ fontSize: '0.82rem' }}>
                                      Admin unlocked this report for updates. Click &ldquo;Edit Correction&rdquo; above to modify and resubmit.
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}

                            {cat === 'rejected' && (
                              <div
                                className={styles.gmailStatusBanner}
                                style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b' }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                  <XCircle size={20} />
                                  <div>
                                    <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Rejected by Admin</div>
                                    <div style={{ fontSize: '0.82rem' }}>
                                      Please contact the Admin team to review the reason and request edit access if needed.
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}

                            <div className={styles.gmailSummaryGrid}>
                              <div className={styles.gmailSummaryItem}>
                                <span className={styles.gmailSummaryLabel}>Applicant / Borrower</span>
                                <span className={styles.gmailSummaryValue}>{applicant}</span>
                              </div>
                              <div className={styles.gmailSummaryItem}>
                                <span className={styles.gmailSummaryLabel}>Reference #</span>
                                <span className={styles.gmailSummaryValue}>{refNo}</span>
                              </div>
                              <div className={styles.gmailSummaryItem}>
                                <span className={styles.gmailSummaryLabel}>Bank &amp; Branch</span>
                                <span className={styles.gmailSummaryValue}>
                                  {inst.bank_name || '—'} {inst.branch_name ? `(${inst.branch_name})` : ''}
                                </span>
                              </div>
                              <div className={styles.gmailSummaryItem}>
                                <span className={styles.gmailSummaryLabel}>Locality</span>
                                <span className={styles.gmailSummaryValue}>{prop.locality_name || '—'}</span>
                              </div>
                              <div className={styles.gmailSummaryItem}>
                                <span className={styles.gmailSummaryLabel}>Inspection Date</span>
                                <span className={styles.gmailSummaryValue}>{inst.date_of_inspection || '—'}</span>
                              </div>
                              <div className={styles.gmailSummaryItem}>
                                <span className={styles.gmailSummaryLabel}>Assessed Market Value</span>
                                <span className={styles.gmailSummaryValue} style={{ color: '#0b57d0' }}>
                                  {marketVal}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })()
                    )
                  ) : (
                    /* ── Gmail Category Tabs + Message List ── */
                    <>
                      <div className={styles.gmailTabs}>
                        <button
                          type="button"
                          className={`${styles.gmailTab} ${activeFolder === 'all' ? styles.gmailTabActive : ''}`}
                          onClick={() => setActiveFolder('all')}
                        >
                          <Inbox size={16} />
                          <span>Primary</span>
                          <span className={styles.gmailTabBadge} style={{ background: '#e2e8f0', color: '#334155' }}>
                            {counts.all}
                          </span>
                        </button>

                        <button
                          type="button"
                          className={`${styles.gmailTab} ${activeFolder === 'allotted' ? styles.gmailTabActive : ''}`}
                          onClick={() => setActiveFolder('allotted')}
                        >
                          <Send size={16} style={{ color: '#1d4ed8' }} />
                          <span>Allotted</span>
                          {counts.allotted > 0 && (
                            <span className={styles.gmailTabBadge} style={{ background: '#dbeafe', color: '#1d4ed8' }}>
                              {counts.allotted}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          className={`${styles.gmailTab} ${activeFolder === 'accepted' ? styles.gmailTabActive : ''}`}
                          onClick={() => setActiveFolder('accepted')}
                        >
                          <Timer size={16} style={{ color: '#059669' }} />
                          <span>Accepted</span>
                          {counts.accepted > 0 && (
                            <span className={styles.gmailTabBadge} style={{ background: '#d1fae5', color: '#065f46' }}>
                              {counts.accepted}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          className={`${styles.gmailTab} ${activeFolder === 'hold' ? styles.gmailTabActive : ''}`}
                          onClick={() => setActiveFolder('hold')}
                        >
                          <PauseCircle size={16} style={{ color: '#d97706' }} />
                          <span>Holded</span>
                          {counts.hold > 0 && (
                            <span className={styles.gmailTabBadge} style={{ background: '#fef3c7', color: '#92400e' }}>
                              {counts.hold}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          className={`${styles.gmailTab} ${activeFolder === 'approved' ? styles.gmailTabActive : ''}`}
                          onClick={() => setActiveFolder('approved')}
                        >
                          <CheckCircle2 size={16} style={{ color: '#15803d' }} />
                          <span>Approved</span>
                          {counts.approved > 0 && (
                            <span className={styles.gmailTabBadge} style={{ background: '#dcfce7', color: '#15803d' }}>
                              {counts.approved}
                            </span>
                          )}
                        </button>
                      </div>

                      <div className={styles.gmailList}>
                        {loading ? (
                          <div style={{ textAlign: 'center', padding: '56px 20px', color: '#64748b' }}>
                            Loading Technical Reports...
                          </div>
                        ) : filteredItems.length === 0 ? (
                          <div style={{ textAlign: 'center', padding: '56px 20px', color: '#64748b' }}>
                            <MailOpen size={36} style={{ margin: '0 auto 10px', opacity: 0.45, display: 'block' }} />
                            <div style={{ fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                              No messages in this folder
                            </div>
                            <div style={{ fontSize: '0.85rem' }}>
                              Try adjusting your filters or click &ldquo;New Valuation&rdquo; to submit a report.
                            </div>
                          </div>
                        ) : (
                          filteredItems.map((item) => {
                            const itemId = item.id || item._id;
                            const cat = getReportCategory(item);
                            const isRead = readIds.includes(itemId);
                            const isStarred = starredIds.includes(itemId);

                            if (item._kind === 'allotment') {
                              return (
                                <div
                                  key={itemId}
                                  className={`${styles.gmailRow} ${isRead ? styles.gmailRowRead : ''}`}
                                  onClick={() => openMessage(item)}
                                >
                                  <button
                                    type="button"
                                    className={`${styles.gmailStarBtn} ${isStarred ? styles.gmailStarBtnActive : ''}`}
                                    onClick={(e) => toggleStar(itemId, e)}
                                  >
                                    <Star size={16} fill={isStarred ? '#eab308' : 'none'} />
                                  </button>

                                  {!isRead ? (
                                    <span className={styles.gmailUnreadDot} title="Unread" />
                                  ) : (
                                    <span className={styles.gmailReadSpacer} />
                                  )}

                                  <div className={styles.gmailSenderCol}>
                                    <span className={`${styles.gmailSenderName} ${!isRead ? styles.gmailBold : ''}`}>
                                      KGN Admin
                                    </span>
                                  </div>

                                  <div className={styles.gmailSubjectCol}>
                                    {renderStatusPill(cat)}
                                    <span className={`${styles.gmailSubjectText} ${!isRead ? styles.gmailBold : ''}`}>
                                      {item.applicant_name || 'New Case'} {item.kgn_case_id ? `(${item.kgn_case_id})` : item.case_id ? `(${item.case_id})` : ''}
                                    </span>
                                    <span className={styles.gmailSnippetText}>
                                      — {item.bank_name || 'Bank'}
                                      {item.branch_name ? ` (${item.branch_name})` : ''}
                                      {cat === 'hold' && item.hold_until ? ` • Hold until: ${item.hold_until}` : ''}
                                      {item.property_address ? ` • ${item.property_address}` : ''}
                                    </span>
                                  </div>

                                  <div className={styles.gmailRowRight} onClick={(e) => e.stopPropagation()}>
                                    {cat === 'accepted' && (
                                      <span
                                        style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '4px',
                                          padding: '3px 8px',
                                          borderRadius: '6px',
                                          background: '#ecfdf5',
                                          color: '#065f46',
                                          fontSize: '0.73rem',
                                          fontWeight: 700,
                                          border: '1px solid #a7f3d0',
                                          fontFamily: 'monospace',
                                        }}
                                      >
                                        <Timer size={12} />
                                        <span>{formatElapsedTimer(item.accepted_at || item.updated_at, nowMs)}</span>
                                      </span>
                                    )}

                                    {cat === 'hold' && (
                                      <span
                                        style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '4px',
                                          padding: '3px 8px',
                                          borderRadius: '6px',
                                          background: '#fffbeb',
                                          color: '#92400e',
                                          fontSize: '0.72rem',
                                          fontWeight: 600,
                                          border: '1px solid #fde68a',
                                        }}
                                      >
                                        <Clock size={12} />
                                        <span>{item.hold_until || formatDateShort(item.hold_started_at)}</span>
                                      </span>
                                    )}

                                    {cat === 'allotted' && (
                                      <div style={{ display: 'flex', gap: '4px' }}>
                                        <button
                                          type="button"
                                          onClick={(e) => handleAcceptAssignment(item, e)}
                                          style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #86efac', background: '#dcfce7', color: '#15803d', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                                        >
                                          Accept
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setActionModal({ open: true, type: 'hold', item, note: '', holdUntil: '' })}
                                          style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #fde68a', background: '#fef3c7', color: '#92400e', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                                        >
                                          Req Docs
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setActionModal({ open: true, type: 'declined', item, note: '', holdUntil: '' })}
                                          style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #fca5a5', background: '#fee2e2', color: '#b91c1c', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                                        >
                                          Decline
                                        </button>
                                      </div>
                                    )}

                                    <span className={`${styles.gmailDateText} ${!isRead ? styles.gmailBold : ''}`}>
                                      {formatDateShort(item.created_at)}
                                    </span>
                                  </div>
                                </div>
                              );
                            }

                            const inst = item.institution_details || item.institutionDetails || {};
                            const prop = item.property_identification || item.propertyIdentification || {};
                            const finalVal = item.final_valuation || item.finalValuation || {};
                            const applicant = item.customer_name || inst.applicant_name || 'Valuation Case';
                            const bank = inst.bank_name || 'Not Specified';
                            const refNo = item.report_number || `KGN-2026-${String(itemId).slice(-4)}`;
                            const marketVal = finalVal.final_market_value
                              ? `₹${Number(finalVal.final_market_value).toLocaleString('en-IN')}`
                              : '';
                            const dateStr = formatDateShort(
                              item.updated_at || inst.date_of_inspection || item.created_at
                            );

                            const senderLabel =
                              cat === 'approved'
                                ? 'KGN Admin'
                                : cat === 'correction'
                                ? 'Admin (Edit)'
                                : cat === 'rejected'
                                ? 'KGN Admin'
                                : cat === 'draft'
                                ? 'Draft'
                                : 'Submitted';

                            return (
                              <div
                                key={itemId}
                                className={`${styles.gmailRow} ${isRead ? styles.gmailRowRead : ''}`}
                                onClick={() => openMessage(item)}
                              >
                                <button
                                  type="button"
                                  className={`${styles.gmailStarBtn} ${isStarred ? styles.gmailStarBtnActive : ''}`}
                                  onClick={(e) => toggleStar(itemId, e)}
                                >
                                  <Star size={16} fill={isStarred ? '#eab308' : 'none'} />
                                </button>

                                {!isRead ? (
                                  <span className={styles.gmailUnreadDot} title="Unread" />
                                ) : (
                                  <span className={styles.gmailReadSpacer} />
                                )}

                                <div className={styles.gmailSenderCol}>
                                  <span className={`${styles.gmailSenderName} ${!isRead ? styles.gmailBold : ''}`}>
                                    {senderLabel}
                                  </span>
                                </div>

                                <div className={styles.gmailSubjectCol}>
                                  {renderStatusPill(cat)}
                                  <span className={`${styles.gmailSubjectText} ${!isRead ? styles.gmailBold : ''}`}>
                                    {applicant} ({refNo})
                                  </span>
                                  <span className={styles.gmailSnippetText}>
                                    — {bank}
                                    {inst.branch_name ? ` (${inst.branch_name})` : ''}
                                    {prop.locality_name ? ` • ${prop.locality_name}` : ''}
                                    {marketVal ? ` • ${marketVal}` : ''}
                                  </span>
                                </div>

                                <div className={styles.gmailRowRight} onClick={(e) => e.stopPropagation()}>
                                  {cat === 'approved' && (
                                    <a
                                      href={`/api/valuations/${encodeURIComponent(itemId)}/generate-pdf?download=1`}
                                      download={`${refNo}.pdf`}
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        padding: '4px 10px',
                                        borderRadius: '6px',
                                        background: '#dcfce7',
                                        color: '#15803d',
                                        fontSize: '0.75rem',
                                        fontWeight: 700,
                                        textDecoration: 'none',
                                        border: '1px solid #bbf7d0',
                                      }}
                                    >
                                      <Download size={12} />
                                      <span>PDF</span>
                                    </a>
                                  )}
                                  {(cat === 'correction' || cat === 'draft') && (
                                    <Link
                                      href={`/property-values?edit=${encodeURIComponent(itemId)}`}
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        padding: '4px 10px',
                                        borderRadius: '6px',
                                        background: '#eff6ff',
                                        color: '#1d4ed8',
                                        fontSize: '0.75rem',
                                        fontWeight: 600,
                                        textDecoration: 'none',
                                        border: '1px solid #bfdbfe',
                                      }}
                                    >
                                      <Pencil size={12} />
                                      <span>Edit</span>
                                    </Link>
                                  )}
                                  {cat === 'draft' && (
                                    <button
                                      type="button"
                                      className={styles.gmailIconBtn}
                                      onClick={(e) => handleDelete(itemId, e)}
                                      style={{ width: '30px', height: '30px', color: '#dc2626' }}
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  )}
                                  <span className={`${styles.gmailDateText} ${!isRead ? styles.gmailBold : ''}`}>
                                    {dateStr}
                                  </span>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
          <Footer />
        </main>
      </div>

      {/* ── Decline / Request Docs (Hold) Modal ── */}
      {actionModal.open && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '16px',
          }}
          onClick={() => setActionModal({ open: false, type: '', item: null, note: '', holdUntil: '' })}
        >
          <form
            onSubmit={submitActionModal}
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff',
              borderRadius: '14px',
              padding: '24px',
              width: '100%',
              maxWidth: '440px',
              boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
            }}
          >
            <h3 style={{ margin: '0 0 6px 0', fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
              {actionModal.type === 'hold' ? 'Request Docs / Put Case on Hold' : 'Decline Allotted Case'}
            </h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '0.84rem', color: '#64748b' }}>
              {actionModal.type === 'hold'
                ? 'Specify the required documents and the hold date / time period.'
                : 'Provide a reason for declining this case.'}
            </p>

            {actionModal.type === 'hold' && (
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                  Hold Date &amp; Time Period *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Until 05-12-2026 (48 Hours)"
                  value={actionModal.holdUntil}
                  onChange={(e) => setActionModal((prev) => ({ ...prev, holdUntil: e.target.value }))}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', color: '#0f172a', background: '#ffffff' }}
                />
              </div>
            )}

            <div style={{ marginBottom: '18px' }}>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                {actionModal.type === 'hold' ? 'Requested Documents / Hold Note *' : 'Decline Reason *'}
              </label>
              <textarea
                rows={3}
                required
                placeholder={actionModal.type === 'hold' ? 'e.g. Need approved building plan & latest EC...' : 'Enter reason...'}
                value={actionModal.note}
                onChange={(e) => setActionModal((prev) => ({ ...prev, note: e.target.value }))}
                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', color: '#0f172a', background: '#ffffff' }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setActionModal({ open: false, type: '', item: null, note: '', holdUntil: '' })}
                style={{ padding: '9px 16px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#334155', fontWeight: 600, cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updatingAction}
                style={{
                  padding: '9px 18px',
                  borderRadius: '8px',
                  border: 'none',
                  background: actionModal.type === 'hold' ? '#d97706' : '#dc2626',
                  color: '#ffffff',
                  fontWeight: 700,
                  cursor: updatingAction ? 'wait' : 'pointer',
                }}
              >
                {updatingAction ? 'Saving...' : actionModal.type === 'hold' ? 'Move to Holded Cases' : 'Confirm Decline'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default ReportList;

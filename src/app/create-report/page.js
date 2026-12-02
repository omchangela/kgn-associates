'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import styles from './CreateReport.module.css';
import Sidebar from '@/components/sidebar/Sidebar';
import Header from '@/components/header/Header';
import Footer from '@/components/footer/Footer';
import { propertyValuationAPI } from '@/services/api';
import gsap from 'gsap';
import { FilePlus, ArrowRight } from 'lucide-react';
import { ApprovedValuerBadge } from '@/components/common/SvgDecorations';

const CreateReport = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [formData, setFormData] = useState({
    report_name: '',
    contact_number: '',
    bank_name: '',
    branch_name: '',
    property_id: '',
    report_type: '',
    description: '',
  });
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const containerRef = useRef(null);
  const cardRef = useRef(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(
        cardRef.current,
        { y: 20, opacity: 0, scale: 0.98 },
        { y: 0, opacity: 1, scale: 1, duration: 0.6, ease: 'power3.out' }
      );
    }, containerRef);
    return () => ctx.revert();
  }, []);

  const toggleSidebar = () => {
    setIsSidebarOpen(!isSidebarOpen);
  };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleCreate = async () => {
    if (!formData.report_name.trim()) {
      alert('Please enter applicant or borrower name');
      return;
    }

    setLoading(true);
    try {
      const created = await propertyValuationAPI.create({
        source: 'fast_intake',
        status: 'under_review',
        institutionDetails: {
          loan_application_id: formData.property_id.trim(),
          applicant_name: formData.report_name.trim(),
          applicant_contact_number: formData.contact_number.trim(),
          bank_name: formData.bank_name.trim(),
          branch_name: formData.branch_name.trim(),
          product_loan_type: formData.report_type.trim(),
          date_of_report: new Date().toISOString().split('T')[0],
        },
        propertyIdentification: {
          address_as_per_actual_site: formData.description.trim(),
          locality_name: formData.description.trim(),
        },
      });
      const kgnId = created?.report_number || '';
      alert(`Valuation entry submitted to Admin Panel!${kgnId ? ` KGN ID: ${kgnId}` : ''}`);
      router.push('/report-list');
    } catch (err) {
      alert(`Error creating report: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.layoutWrapper} ref={containerRef}>
      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

      <div className={styles.rightSide}>
        <Header onMenuToggle={toggleSidebar} />

        <main className={styles.mainScrollArea}>
          <div className={styles.contentPadding}>
            <div style={{ marginBottom: '24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <ApprovedValuerBadge size={16} />
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Manual Entry &bull; Syncs to Admin Panel
                </span>
              </div>
              <h1 className={styles.pageTitle}>Create Valuation Entry</h1>
              <p className={styles.subHeading}>
                Enter all valuation details manually — entries reflect immediately in the Admin Panel
              </p>
            </div>

            <div className={styles.card} ref={cardRef}>
              <div className={styles.formGrid}>
                <div className={styles.inputGroup}>
                  <label>Applicant / Borrower Name *</label>
                  <input
                    type="text"
                    name="report_name"
                    placeholder="Enter applicant / borrower name"
                    className={styles.input}
                    value={formData.report_name}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label>Applicant Contact Number</label>
                  <input
                    type="tel"
                    name="contact_number"
                    placeholder="Enter mobile number"
                    className={styles.input}
                    value={formData.contact_number}
                    onChange={handleChange}
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label>Lending Institution / Bank (Manual Entry)</label>
                  <input
                    type="text"
                    name="bank_name"
                    list="kgn-bank-suggestions"
                    placeholder="Type any bank or institution name..."
                    className={styles.input}
                    value={formData.bank_name}
                    onChange={handleChange}
                  />
                  <datalist id="kgn-bank-suggestions">
                    <option value="State Bank of India" />
                    <option value="Vistaar Financial Services Pvt. Ltd." />
                    <option value="Tyger Capital Pvt. Ltd." />
                    <option value="HDFC Bank Ltd." />
                    <option value="ICICI Bank Ltd." />
                    <option value="Axis Bank" />
                    <option value="Mas Financial Services Ltd." />
                    <option value="Muthoot Fincorp Ltd." />
                  </datalist>
                </div>

                <div className={styles.inputGroup}>
                  <label>Branch Name</label>
                  <input
                    type="text"
                    name="branch_name"
                    placeholder="Enter branch name"
                    className={styles.input}
                    value={formData.branch_name}
                    onChange={handleChange}
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label>Loan Application / Bank Case ID</label>
                  <input
                    type="text"
                    name="property_id"
                    placeholder="e.g. SBI-HL-2026-8891"
                    className={styles.input}
                    value={formData.property_id}
                    onChange={handleChange}
                  />
                </div>

                <div className={styles.inputGroup}>
                  <label>Valuation Dossier Type (Manual Entry)</label>
                  <input
                    type="text"
                    name="report_type"
                    list="kgn-dossier-suggestions"
                    placeholder="Type dossier / case type (e.g. REGULAR, FRESH, AUDIT)..."
                    className={styles.input}
                    value={formData.report_type}
                    onChange={handleChange}
                  />
                  <datalist id="kgn-dossier-suggestions">
                    <option value="Full Residential & Commercial Valuation" />
                    <option value="Site Inspection & Progress Valuation" />
                    <option value="Fair Market Value & Realizable Estimate" />
                    <option value="REGULAR" />
                    <option value="FRESH" />
                    <option value="AUDIT" />
                  </datalist>
                </div>

                <div className={styles.inputGroup} style={{ gridColumn: '1 / -1' }}>
                  <label>Property Address / Locality</label>
                  <textarea
                    name="description"
                    placeholder="Enter full property address, survey no., plot/flat no., and city..."
                    className={styles.textarea}
                    rows="3"
                    value={formData.description}
                    onChange={handleChange}
                  />
                </div>
              </div>

              <div className={styles.buttonGroup}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => router.push('/dashboard')}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={`${styles.createBtn} btn-shimmer`}
                  onClick={handleCreate}
                  disabled={loading}
                >
                  <FilePlus size={18} />
                  <span>{loading ? 'Submitting...' : 'Submit Valuation Entry'}</span>
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </div>
          <Footer />
        </main>
      </div>
    </div>
  );
};

export default CreateReport;

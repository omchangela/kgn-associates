'use client';
import React, { useState, createContext, useContext, useRef, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import styles from './PropertyValues.module.css';
import Sidebar from '@/components/sidebar/Sidebar';
import Header from '@/components/header/Header';
import Footer from '@/components/footer/Footer';
import { Calendar, ChevronRight, ChevronDown, Plus, Trash2, Upload, PenTool, RotateCcw, Lock, Unlock, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { propertyValuationAPI } from '@/services/api';
import { initialFormData, getSampleFormData, sanitizePayload, parseNumber, roundCoord, emptyPhoto, emptyPhotoGroup } from './propertyFormState';
import gsap from 'gsap';
import { ApprovedValuerBadge } from '@/components/common/SvgDecorations';
import dynamic from 'next/dynamic';
const MapPicker = dynamic(() => import('@/components/MapPicker/MapPicker'), { ssr: false });

const FormContext = createContext(null);

const useFormContext = () => {
  const ctx = useContext(FormContext);
  if (!ctx) throw new Error('Form components must be used within PropertyValues');
  return ctx;
};

const directionOptions = [
  { value: '', label: 'Select' },
  { value: 'north', label: 'North' },
  { value: 'south', label: 'South' },
  { value: 'east', label: 'East' },
  { value: 'west', label: 'West' },
  { value: 'north_east', label: 'North-East' },
  { value: 'north_west', label: 'North-West' },
  { value: 'south_east', label: 'South-East' },
  { value: 'south_west', label: 'South-West' },
];

const approachRoadOptions = [
  { value: '', label: 'Select' },
  { value: 'black_top_road', label: 'Black Top Road' },
  { value: 'bitumen_road', label: 'Bitumen Road' },
  { value: 'cement_concrete_road', label: 'Cement Concrete Road' },
  { value: 'gravel_road', label: 'Gravel Road' },
  { value: 'sand_road', label: 'Sand Road' },
  { value: 'mud_road', label: 'Mud Road' },
  { value: 'others', label: 'Others' },
];

const accessOptions = [
  { value: '', label: 'Select' },
  { value: 'public', label: 'Public' },
  { value: 'private', label: 'Private' },
];

const PropertyValues = () => {
  const searchParams = useSearchParams();
  const editId = searchParams.get('edit');
  const isAdminParam = searchParams.get('admin') === '1';

  const tabs = ["Institution Details", "Property", "Schedule", "Infrastructure", "Technical", "Property Market Value", "Final Valuation", "Location", "Characteristics", "Photos"];
  const [activeTab, setActiveTab] = useState("Institution Details");
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [formData, setFormData] = useState(initialFormData);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [editReportId, setEditReportId] = useState(null);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [showPropertyDetails, setShowPropertyDetails] = useState(false);
  const [reportStatus, setReportStatus] = useState('draft');
  const [allowEmployeeEdit, setAllowEmployeeEdit] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [kgnCaseId, setKgnCaseId] = useState('');
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsAccuracyNote, setGpsAccuracyNote] = useState('');
  const tabContentRef = useRef(null);

  const defaultTabConfig = {
    tab1: { institution: true, basic: true },
    tab2: { docs: true, actual: true, plan: true },
    tab3: { actual: true, docs: true, plan: true },
    tab5: { actual: true, docs: true, plan: true },
    tab6: { actual: true, docs: true, plan: true, guideline: true },
    tab9: { characteristics: true, ndma: true, remarks: true },
  };
  const [tabConfig, setTabConfig] = useState(defaultTabConfig);
  const [openConfigTab, setOpenConfigTab] = useState(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('kgn_10tab_config');
      if (saved) {
        const parsed = JSON.parse(saved);
        setTabConfig((prev) => ({
          tab1: { ...prev.tab1, ...(parsed.tab1 || {}) },
          tab2: { ...prev.tab2, ...(parsed.tab2 || {}) },
          tab3: { ...prev.tab3, ...(parsed.tab3 || {}) },
          tab5: { ...prev.tab5, ...(parsed.tab5 || {}) },
          tab6: { ...prev.tab6, ...(parsed.tab6 || {}) },
          tab9: { ...prev.tab9, ...(parsed.tab9 || {}) },
        }));
      }
    } catch {}
  }, []);

  const toggleTabConfigOption = (tabKey, optionKey) => {
    setTabConfig((prev) => {
      const updated = {
        ...prev,
        [tabKey]: {
          ...prev[tabKey],
          [optionKey]: !prev[tabKey][optionKey],
        },
      };
      try {
        localStorage.setItem('kgn_10tab_config', JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const resetAllTabConfig = () => {
    setTabConfig(defaultTabConfig);
    try {
      localStorage.setItem('kgn_10tab_config', JSON.stringify(defaultTabConfig));
    } catch {}
  };

  const MASTER_CONFIG_GROUPS = [
    {
      tabKey: 'tab1',
      title: 'Tab 1: Institution Details',
      options: [
        { key: 'institution', label: 'Institution' },
        { key: 'basic', label: 'Basic' },
      ],
    },
    {
      tabKey: 'tab2',
      title: 'Tab 2: Property Identification Details',
      options: [
        { key: 'docs', label: 'Address as per Document' },
        { key: 'actual', label: 'Address as per Actual' },
        { key: 'plan', label: 'Address as per Plan' },
      ],
    },
    {
      tabKey: 'tab3',
      title: 'Tab 3: Demarcation Details',
      options: [
        { key: 'actual', label: 'As Per Actual Visit' },
        { key: 'docs', label: 'As per Documents' },
        { key: 'plan', label: 'As Per Plan' },
      ],
    },
    {
      tabKey: 'tab5',
      title: 'Tab 5: Technical Details & Measurements',
      options: [
        { key: 'actual', label: 'As per Actual' },
        { key: 'docs', label: 'As per Documents' },
        { key: 'plan', label: 'As per Plan' },
      ],
    },
    {
      tabKey: 'tab6',
      title: 'Tab 6: Property Market Value Assessment',
      options: [
        { key: 'actual', label: 'As per Actual' },
        { key: 'docs', label: 'As per Documents' },
        { key: 'plan', label: 'As per Plan' },
        { key: 'guideline', label: 'Property Guideline Value Assessment' },
      ],
    },
    {
      tabKey: 'tab9',
      title: 'Tab 9: Characteristics of Property Specifications',
      options: [
        { key: 'characteristics', label: 'Property Characteristics' },
        { key: 'ndma', label: 'NDMA Parameters' },
        { key: 'remarks', label: 'Remarks' },
      ],
    },
  ];

  const renderMasterConfigBar = () => {
    const totalOptions = MASTER_CONFIG_GROUPS.reduce((sum, g) => sum + g.options.length, 0);
    const activeCount = MASTER_CONFIG_GROUPS.reduce(
      (sum, g) => sum + g.options.filter((o) => (tabConfig[g.tabKey] || {})[o.key] !== false).length,
      0
    );
    const isOpen = openConfigTab === 'master';
    return (
      <div style={{ marginBottom: '18px', width: isOpen ? '100%' : 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={() => setOpenConfigTab(isOpen ? null : 'master')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '7px 14px',
              borderRadius: '8px',
              border: isOpen ? '1px solid #C9A84C' : '1px solid rgba(201, 168, 76, 0.45)',
              background: isOpen ? 'rgba(201, 168, 76, 0.2)' : 'rgba(201, 168, 76, 0.08)',
              color: 'var(--primary-gold, #C9A84C)',
              fontSize: '0.84rem',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <SlidersHorizontal size={15} />
            <span>Configure Fields</span>
            <span style={{
              fontSize: '0.75rem',
              padding: '1px 7px',
              borderRadius: '999px',
              background: 'rgba(201, 168, 76, 0.22)',
              fontWeight: 700,
            }}>
              {activeCount}/{totalOptions}
            </span>
          </button>
        </div>
        {isOpen && (
          <div
            style={{
              marginTop: '12px',
              padding: '16px 18px',
              borderRadius: '10px',
              background: 'rgba(201, 168, 76, 0.06)',
              border: '1px solid rgba(201, 168, 76, 0.35)',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--primary-gold, #C9A84C)' }}>
                Configure Visible Sections & Columns Across All Tabs
              </span>
              <button
                type="button"
                onClick={resetAllTabConfig}
                style={{
                  padding: '5px 12px',
                  borderRadius: '6px',
                  border: '1px solid rgba(148, 163, 184, 0.35)',
                  background: 'transparent',
                  color: 'var(--text-secondary)',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Show All
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '12px' }}>
              {MASTER_CONFIG_GROUPS.map((group) => {
                const cfg = tabConfig[group.tabKey] || {};
                return (
                  <div
                    key={group.tabKey}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      background: 'rgba(255, 255, 255, 0.03)',
                      border: '1px solid rgba(201, 168, 76, 0.2)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {group.title}
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {group.options.map((opt) => {
                        const checked = cfg[opt.key] !== false;
                        return (
                          <label
                            key={opt.key}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '5px 10px',
                              borderRadius: '18px',
                              cursor: 'pointer',
                              fontSize: '0.79rem',
                              fontWeight: checked ? 600 : 500,
                              border: checked ? '1px solid #C9A84C' : '1px solid rgba(148, 163, 184, 0.35)',
                              background: checked ? 'rgba(201, 168, 76, 0.18)' : 'transparent',
                              color: checked ? 'var(--text-primary)' : 'var(--text-muted, #94a3b8)',
                              userSelect: 'none',
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleTabConfigOption(group.tabKey, opt.key)}
                              style={{ accentColor: '#C9A84C', cursor: 'pointer', width: '13px', height: '13px' }}
                            />
                            <span>{opt.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  // ── Detect Admin Session ──────────────────────────────────────────────────
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const isAdm = isAdminParam || Boolean(localStorage.getItem('admin_token')) || document.referrer.includes('/admin');
      setIsAdmin(isAdm);
    }
  }, [isAdminParam]);

  // ── Lockout check: employees cannot edit unless unlocked or draft ─────────
  const isLockedForUser = Boolean(
    editId &&
    !isAdmin &&
    !allowEmployeeEdit &&
    reportStatus !== 'draft' &&
    reportStatus !== 'correction_needed'
  );

  // ── Load existing report when ?edit=ID is in URL ──────────────────────────
  useEffect(() => {
    if (!editId) return;
    setLoadingEdit(true);
    setIsEditMode(true);
    setEditReportId(editId);
    fetch(`/api/valuations/${encodeURIComponent(editId)}/full_details`)
      .then(r => r.json())
      .then(data => {
        if (data && !data.detail) {
          setReportStatus(data.status || 'draft');
          setAllowEmployeeEdit(Boolean(data.allow_employee_edit));

          const normalizePhoto = (p, idx) => ({
            ...emptyPhoto(),
            ...p,
            id: p?.id || (Date.now() + idx + Math.random()),
            file: null,
            preview: p?.preview || p?.photo || p?.url || p?.image_url || '',
            description: p?.description || '',
          });

          const rawPhotos = Array.isArray(data.photos) ? data.photos : [];
          const normalizedPhotos = rawPhotos.map(normalizePhoto);

          const rawGroups = Array.isArray(data.photo_groups || data.photoGroups)
            ? (data.photo_groups || data.photoGroups)
            : [];
          const rawNotes = Array.isArray(data.photo_graphs_notes) ? data.photo_graphs_notes : [];

          let normalizedGroups = [];
          if (rawGroups.length > 0) {
            normalizedGroups = rawGroups.map((g, gIdx) => ({
              id: g?.id || gIdx + 1,
              note: g?.note ?? rawNotes[gIdx] ?? '',
              photos: Array.isArray(g?.photos) && g.photos.length > 0
                ? g.photos.map((p, pIdx) => normalizePhoto(p, gIdx * 100 + pIdx))
                : [emptyPhoto()],
            }));
          } else if (normalizedPhotos.length > 0) {
            const byGroup = new Map();
            normalizedPhotos.forEach((p) => {
              const gid = p.group_id || 1;
              if (!byGroup.has(gid)) {
                byGroup.set(gid, {
                  id: gid,
                  note: p.group_note || rawNotes[0] || data.photo_graphs_note || '',
                  photos: [],
                });
              }
              byGroup.get(gid).photos.push(p);
            });
            normalizedGroups = Array.from(byGroup.values());
          }

          setFormData(prev => ({
            ...prev,
            institutionDetails:        data.institution_details        || data.institutionDetails        || prev.institutionDetails,
            verifiedDocuments:         data.verified_documents         || data.verifiedDocuments         || prev.verifiedDocuments,
            propertyIdentification:    data.property_identification    || data.propertyIdentification    || prev.propertyIdentification,
            scheduleDetails:           data.schedule_details           || data.scheduleDetails           || prev.scheduleDetails,
            infrastructureDetails:     data.infrastructure_details     || data.infrastructureDetails     || prev.infrastructureDetails,
            technicalDetails:          data.technical_details          || data.technicalDetails          || prev.technicalDetails,
            finalValuation:            data.final_valuation            || data.finalValuation            || prev.finalValuation,
            locationDetails:           data.location_details           || data.locationDetails           || prev.locationDetails,
            propertyCharacteristics:   data.property_characteristics   || data.propertyCharacteristics   || prev.propertyCharacteristics,
            ndmaParameters:            data.ndma_parameters            || data.ndmaParameters            || prev.ndmaParameters,
            landExtentValuations:        data.land_extent_valuations        || data.landExtentValuations        || prev.landExtentValuations,
            perCardLandExtentValuations: data.per_card_land_extent_valuations || data.perCardLandExtentValuations || prev.perCardLandExtentValuations,
            selected_land_card:          data.selected_land_card            || prev.selected_land_card,
            guidelineLandExtentValuations: data.guideline_land_extent_valuations || data.guidelineLandExtentValuations || prev.guidelineLandExtentValuations,
            perCardGuidelineLandExtentValuations: data.per_card_guideline_land_extent_valuations || data.perCardGuidelineLandExtentValuations || prev.perCardGuidelineLandExtentValuations,
            selected_guideline_land_card: data.selected_guideline_land_card || prev.selected_guideline_land_card,
            structureValuations:         data.structure_valuations          || data.structureValuations         || prev.structureValuations,
            perFloorStructureValuations: data.per_floor_structure_valuations || data.perFloorStructureValuations || prev.perFloorStructureValuations,
            selected_building_spec_card: data.selected_building_spec_card   || prev.selected_building_spec_card,
            amenityValuations:           data.amenity_valuations           || data.amenityValuations           || prev.amenityValuations,
            ...(normalizedGroups.length > 0 ? { photoGroups: normalizedGroups } : {}),
            ...(normalizedPhotos.length > 0 ? { photos: normalizedPhotos } : {}),
            photo_graphs_notes:          rawNotes.length > 0 ? rawNotes : prev.photo_graphs_notes,
            photo_graphs_note:           data.photo_graphs_note || rawNotes[0] || prev.photo_graphs_note,
            photoRemarks:                data.photo_remarks || data.photoRemarks || prev.photoRemarks,
            signatures:                  data.signatures || prev.signatures,
          }));
        }
      })
      .catch(err => console.error('Failed to load report for editing:', err))
      .finally(() => setLoadingEdit(false));
  }, [editId]);

  // ── Pre-fill form from URL query params (when opening from Admin Allotment or Employee Inbox) ──
  useEffect(() => {
    if (editId) return;
    const kgnIdParam = searchParams.get('kgn_case_id') || '';
    if (kgnIdParam) setKgnCaseId(kgnIdParam);
    const caseId = searchParams.get('case_id') || '';
    const applicant = searchParams.get('applicant') || '';
    const contact = searchParams.get('contact') || '';
    const bank = searchParams.get('bank') || '';
    const branch = searchParams.get('branch') || '';
    const address = searchParams.get('address') || '';
    const engineer = searchParams.get('engineer') || '';
    if (!caseId && !applicant && !contact && !bank && !branch && !address && !engineer) return;

    setFormData(prev => ({
      ...prev,
      institutionDetails: {
        ...prev.institutionDetails,
        ...(caseId && { loan_application_id: caseId }),
        ...(applicant && { applicant_name: applicant }),
        ...(contact && { applicant_contact_number: contact }),
        ...(bank && { bank_name: bank }),
        ...(branch && { branch_name: branch }),
        ...(engineer && { site_engineer_name: engineer }),
      },
      propertyIdentification: {
        ...prev.propertyIdentification,
        ...(address && { address_as_per_actual_site: address }),
      },
    }));
  }, [editId, searchParams]);

  useEffect(() => {
    if (tabContentRef.current) {
      gsap.fromTo(
        tabContentRef.current,
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' }
      );
    }
  }, [activeTab]);

  const toggleSidebar = () => {
    setIsSidebarOpen(!isSidebarOpen);
  };

  const handleNext = () => {
    const currentIndex = tabs.indexOf(activeTab);
    if (currentIndex < tabs.length - 1) {
      setActiveTab(tabs[currentIndex + 1]);
    }
  };

  const handlePrevious = () => {
    const currentIndex = tabs.indexOf(activeTab);
    if (currentIndex > 0) {
      setActiveTab(tabs[currentIndex - 1]);
    }
  };

  const updateField = (section, field, value) => {
    setFormData(prev => ({
      ...prev,
      [section]: {
        ...prev[section],
        [field]: value,
      },
    }));
  };

  const updateTableRow = (section, index, field, value) => {
    setFormData(prev => ({
      ...prev,
      [section]: prev[section].map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    }));
  };

  const addTableRow = (section, emptyRow) => {
    setFormData(prev => ({
      ...prev,
      [section]: [...prev[section], emptyRow],
    }));
  };

  const removeTableRow = (section, index) => {
    setFormData(prev => ({
      ...prev,
      [section]: prev[section].filter((_, i) => i !== index),
    }));
  };

  const getPhotoGroups = (data) => {
    if (data.photoGroups && Array.isArray(data.photoGroups) && data.photoGroups.length > 0) {
      return data.photoGroups;
    }
    const existingPhotos = data.photos && data.photos.length > 0 ? data.photos : [emptyPhoto()];
    return [
      {
        id: 1,
        note: data.photo_graphs_note || (Array.isArray(data.photo_graphs_notes) ? data.photo_graphs_notes[0] : '') || '',
        photos: existingPhotos,
      }
    ];
  };

  const syncPhotoState = (groups) => {
    const flattenedPhotos = groups.flatMap(g =>
      (g.photos || []).map(p => ({
        ...p,
        group_id: g.id,
        group_note: g.note || '',
      }))
    );
    const notes = groups.map(g => g.note || '');
    return {
      photoGroups: groups,
      photos: flattenedPhotos.length > 0 ? flattenedPhotos : [emptyPhoto()],
      photo_graphs_notes: notes,
      photo_graphs_note: notes[0] || '',
    };
  };

  const addPhotoGroup = () => {
    setFormData(prev => {
      const currentGroups = getPhotoGroups(prev);
      const newGroup = emptyPhotoGroup();
      const nextGroups = [...currentGroups, newGroup];
      return {
        ...prev,
        ...syncPhotoState(nextGroups),
      };
    });
  };

  const removePhotoGroup = (groupId) => {
    setFormData(prev => {
      const currentGroups = getPhotoGroups(prev);
      if (currentGroups.length <= 1) return prev;
      const nextGroups = currentGroups.filter(g => g.id !== groupId);
      return {
        ...prev,
        ...syncPhotoState(nextGroups),
      };
    });
  };

  const updatePhotoGroupNote = (groupId, note) => {
    setFormData(prev => {
      const currentGroups = getPhotoGroups(prev);
      const nextGroups = currentGroups.map(g => g.id === groupId ? { ...g, note } : g);
      return {
        ...prev,
        ...syncPhotoState(nextGroups),
      };
    });
  };

  const addPhotoToGroup = (groupId) => {
    setFormData(prev => {
      const currentGroups = getPhotoGroups(prev);
      const nextGroups = currentGroups.map(g => {
        if (g.id !== groupId) return g;
        return {
          ...g,
          photos: [...(g.photos || []), emptyPhoto()],
        };
      });
      return {
        ...prev,
        ...syncPhotoState(nextGroups),
      };
    });
  };

  const addPhotosToGroup = (groupId, targetPhotoId, entries) => {
    if (!entries || entries.length === 0) return;
    setFormData(prev => {
      const currentGroups = getPhotoGroups(prev);
      const nextGroups = currentGroups.map(g => {
        if (g.id !== groupId) return g;
        const existing = [...(g.photos || [])];
        if (targetPhotoId != null) {
          const idx = existing.findIndex(p => p.id === targetPhotoId);
          if (idx !== -1) {
            existing[idx] = { ...existing[idx], ...entries[0] };
            const extra = entries.slice(1).map(entry => ({ ...emptyPhoto(), ...entry }));
            existing.splice(idx + 1, 0, ...extra);
            return { ...g, photos: existing };
          }
        }
        // Bulk upload from header button: fill empty unused slots first, append rest
        const remaining = [...entries];
        const filled = existing.map(p => {
          if (!p.file && !p.preview && remaining.length > 0) {
            return { ...p, ...remaining.shift() };
          }
          return p;
        });
        const extra = remaining.map(entry => ({ ...emptyPhoto(), ...entry }));
        return { ...g, photos: [...filled, ...extra] };
      });
      return {
        ...prev,
        ...syncPhotoState(nextGroups),
      };
    });
  };

  const removePhotoFromGroup = (groupId, photoId) => {
    setFormData(prev => {
      const currentGroups = getPhotoGroups(prev);
      const nextGroups = currentGroups.map(g => {
        if (g.id !== groupId) return g;
        if ((g.photos || []).length <= 1) return g;
        return {
          ...g,
          photos: g.photos.filter(p => p.id !== photoId),
        };
      });
      return {
        ...prev,
        ...syncPhotoState(nextGroups),
      };
    });
  };

  const updatePhotoInGroup = (groupId, photoId, updates) => {
    setFormData(prev => {
      const currentGroups = getPhotoGroups(prev);
      const nextGroups = currentGroups.map(g => {
        if (g.id !== groupId) return g;
        return {
          ...g,
          photos: (g.photos || []).map(p => p.id === photoId ? { ...p, ...updates } : p),
        };
      });
      return {
        ...prev,
        ...syncPhotoState(nextGroups),
      };
    });
  };

  const updatePhoto = (id, updates) => {
    setFormData(prev => {
      const currentGroups = getPhotoGroups(prev);
      const nextGroups = currentGroups.map(g => ({
        ...g,
        photos: (g.photos || []).map(p => (p.id === id ? { ...p, ...updates } : p)),
      }));
      return {
        ...prev,
        ...syncPhotoState(nextGroups),
      };
    });
  };

  const addPhotoRow = () => {
    setFormData(prev => {
      const currentGroups = getPhotoGroups(prev);
      const lastGroup = currentGroups[currentGroups.length - 1];
      if (lastGroup) {
        return {
          ...prev,
          ...syncPhotoState(currentGroups.map((g, idx) => idx === currentGroups.length - 1 ? {
            ...g,
            photos: [...(g.photos || []), emptyPhoto()]
          } : g))
        };
      }
      return prev;
    });
  };

  const removePhotoRow = (id) => {
    setFormData(prev => {
      const currentGroups = getPhotoGroups(prev);
      const nextGroups = currentGroups.map(g => ({
        ...g,
        photos: g.photos.length > 1 ? g.photos.filter(p => p.id !== id) : g.photos,
      }));
      return {
        ...prev,
        ...syncPhotoState(nextGroups),
      };
    });
  };

  const postSection = async (apiFn, id, sectionData) => {
    return apiFn(id, sanitizePayload(sectionData));
  };

  const fillSampleData = () => {
    setFormData(getSampleFormData());
    alert('Sample data loaded. Click Submit to test save & PDF.');
  };

  const clearForm = () => {
    setFormData(initialFormData);
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      const id = `val_${Date.now()}`;
      const payload = {
        id,
        _id: id,
        report_number: `KGN-2026-${id.slice(-4)}`,
        status: 'completed',
        institutionDetails: formData.institutionDetails,
        verifiedDocuments: formData.verifiedDocuments || [],
        propertyIdentification: formData.propertyIdentification,
        scheduleDetails: formData.scheduleDetails,
        infrastructureDetails: {
          ...formData.infrastructureDetails,
          roads_details: Array.from(
            {
              length: (() => {
                const r = parseInt(formData.infrastructureDetails?.number_of_roads, 10);
                return Number.isNaN(r) ? 1 : Math.max(0, Math.min(10, r));
              })(),
            },
            (_, idx) => {
              const roadNum = idx + 1;
              return {
                road_number: roadNum,
                type_of_access: roadNum === 1 ? formData.infrastructureDetails?.type_of_access : formData.infrastructureDetails?.[`type_of_access_${roadNum}`],
                road_direction: roadNum === 1 ? formData.infrastructureDetails?.road_direction : formData.infrastructureDetails?.[`road_direction_${roadNum}`],
                approach_road_type: roadNum === 1 ? formData.infrastructureDetails?.approach_road_type : formData.infrastructureDetails?.[`approach_road_type_${roadNum}`],
                other_approach_road_type: roadNum === 1 ? formData.infrastructureDetails?.other_approach_road_type : formData.infrastructureDetails?.[`other_approach_road_type_${roadNum}`],
                road_width_ft: roadNum === 1 ? formData.infrastructureDetails?.road_width_ft : formData.infrastructureDetails?.[`road_width_ft_${roadNum}`],
              };
            }
          ),
        },
        technicalDetails: formData.technicalDetails,
        finalValuation: formData.finalValuation,
        locationDetails: formData.locationDetails,
        propertyCharacteristics: formData.propertyCharacteristics,
        ndmaParameters: formData.ndmaParameters,
        landExtentValuations: (() => {
          const rawLand = formData.technicalDetails?.landMeasurements;
          const cards = Array.isArray(rawLand) ? rawLand : (rawLand && typeof rawLand === 'object' ? [rawLand] : []);
          const rows = (cards.length > 1 && formData.perCardLandExtentValuations?.['all'])
            ? formData.perCardLandExtentValuations['all']
            : (formData.landExtentValuations || []);
          return rows
            .filter((row) => row.land_extent_sqft || row.cost_per_sqft || row.total_value)
            .map((row) => ({
              basis_of_valuation: row.basis_of_valuation,
              land_extent_sqft: parseNumber(row.land_extent_sqft),
              cost_per_sqft: parseNumber(row.cost_per_sqft),
              total_value: parseNumber(row.total_value),
            }));
        })(),
        selected_land_card: formData.selected_land_card || 'all',
        perCardLandExtentValuations: Object.fromEntries(
          Object.entries(formData.perCardLandExtentValuations || {}).map(([cardKey, rows]) => [
            cardKey,
            (Array.isArray(rows) ? rows : [])
              .filter((row) => row.land_extent_sqft || row.cost_per_sqft || row.total_value)
              .map((row) => ({
                basis_of_valuation: row.basis_of_valuation,
                land_extent_sqft: parseNumber(row.land_extent_sqft),
                cost_per_sqft: parseNumber(row.cost_per_sqft),
                total_value: parseNumber(row.total_value),
              })),
          ])
        ),
        land_valuation_basis: formData.land_valuation_basis || 'as_per_documents',
        guidelineLandExtentValuations: (() => {
          const rawLand = formData.technicalDetails?.landMeasurements;
          const cards = Array.isArray(rawLand) ? rawLand : (rawLand && typeof rawLand === 'object' ? [rawLand] : []);
          const rows = (cards.length > 1 && formData.perCardGuidelineLandExtentValuations?.['all'])
            ? formData.perCardGuidelineLandExtentValuations['all']
            : (formData.guidelineLandExtentValuations || []);
          return rows
            .filter((row) => row.land_extent_sqft || row.cost_per_sqft || row.total_value)
            .map((row) => ({
              basis_of_valuation: row.basis_of_valuation,
              land_extent_sqft: parseNumber(row.land_extent_sqft),
              cost_per_sqft: parseNumber(row.cost_per_sqft),
              total_value: parseNumber(row.total_value),
            }));
        })(),
        selected_guideline_land_card: formData.selected_guideline_land_card || 'all',
        perCardGuidelineLandExtentValuations: Object.fromEntries(
          Object.entries(formData.perCardGuidelineLandExtentValuations || {}).map(([cardKey, rows]) => [
            cardKey,
            (Array.isArray(rows) ? rows : [])
              .filter((row) => row.land_extent_sqft || row.cost_per_sqft || row.total_value)
              .map((row) => ({
                basis_of_valuation: row.basis_of_valuation,
                land_extent_sqft: parseNumber(row.land_extent_sqft),
                cost_per_sqft: parseNumber(row.cost_per_sqft),
                total_value: parseNumber(row.total_value),
              })),
          ])
        ),
        guideline_land_valuation_basis: formData.guideline_land_valuation_basis || 'as_per_documents',
        structureValuations: (() => {
          const rawBm = formData.technicalDetails?.buildingMeasurements;
          const cards = Array.isArray(rawBm) ? rawBm : (rawBm && typeof rawBm === 'object' ? [rawBm] : []);
          const rows = (cards.length > 1 && formData.perFloorStructureValuations?.['all'])
            ? formData.perFloorStructureValuations['all']
            : (formData.structureValuations || []);
          return rows
            .filter((row) => row.area_sqft || row.cost_per_sqft || row.total_value)
            .map((row) => ({
              floor_details: row.floor_details,
              area_sqft: parseNumber(row.area_sqft),
              recommendation_of_funding: row.recommendation_of_funding,
              cost_per_sqft: parseNumber(row.cost_per_sqft),
              total_value: parseNumber(row.total_value),
            }));
        })(),
        // Include all per-floor data so PDF/reports can reference any floor's values
        perFloorStructureValuations: Object.fromEntries(
          Object.entries(formData.perFloorStructureValuations || {}).map(([floorKey, rows]) => [
            floorKey,
            (Array.isArray(rows) ? rows : [])
              .filter((row) => row.area_sqft || row.cost_per_sqft || row.total_value)
              .map((row) => ({
                floor_details: row.floor_details,
                area_sqft: parseNumber(row.area_sqft),
                recommendation_of_funding: row.recommendation_of_funding,
                cost_per_sqft: parseNumber(row.cost_per_sqft),
                total_value: parseNumber(row.total_value),
              })),
          ])
        ),
        selected_building_spec_card: formData.selected_building_spec_card || 'all',
        structure_valuation_basis: formData.structure_valuation_basis || 'as_per_actual',
        amenityValuations: formData.amenityValuations
          .filter((row) => row.amenity_name || row.amenity_value)
          .map((row) => ({
            amenity_name: row.amenity_name,
            amenity_value: parseNumber(row.amenity_value),
          })),
        photos: (formData.photos || []).map((p) => ({
          id: p.id,
          description: p.description || '',
          latitude: roundCoord(p.latitude),
          longitude: roundCoord(p.longitude),
          locality: p.locality || '',
          region: p.region || '',
          bearing_degrees: p.bearing_degrees || '',
          bearing_direction: p.bearing_direction || '',
          captured_at: p.captured_at || '',
          photo: p.preview || p.photo || '',
          preview: p.preview || p.photo || '',
          group_id: p.group_id || 1,
          group_note: p.group_note || '',
        })),
        photoGroups: (formData.photoGroups || []).map((g) => ({
          id: g.id,
          note: g.note || '',
          photos: (g.photos || []).map((p) => ({
            id: p.id,
            description: p.description || '',
            latitude: roundCoord(p.latitude),
            longitude: roundCoord(p.longitude),
            locality: p.locality || '',
            region: p.region || '',
            bearing_degrees: p.bearing_degrees || '',
            bearing_direction: p.bearing_direction || '',
            captured_at: p.captured_at || '',
            photo: p.preview || p.photo || '',
            preview: p.preview || p.photo || '',
          })),
        })),
        photo_graphs_notes: formData.photoGroups ? formData.photoGroups.map(g => g.note) : (formData.photo_graphs_notes || []),
        photo_graphs_note: formData.photoGroups?.[0]?.note || formData.photo_graphs_note || '',
        photoRemarks: formData.photoRemarks || {},
        signatures: formData.signatures || {},
      };

      // 1 single instant atomic save in MySQL (under 20ms)
      if (isEditMode && editReportId) {
        if (isLockedForUser) {
          alert('This report is locked for editing. Please contact Administrator to grant edit access before making corrections.');
          return;
        }

        const updatedStatus = isAdmin ? (reportStatus || 'completed') : 'under_review';
        const updatedAllowEdit = isAdmin ? allowEmployeeEdit : false;

        // UPDATE existing report
        await propertyValuationAPI.saveFullValuation({
          ...payload,
          id: editReportId,
          _id: editReportId,
          status: updatedStatus,
          allow_employee_edit: updatedAllowEdit,
        });

        // Sync report status & lock to memory store / database
        try {
          await fetch('/api/admin/reports/status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              reportId: editReportId,
              status: updatedStatus,
              allow_employee_edit: updatedAllowEdit,
            }),
          });
        } catch (_) {}

        if (isAdmin) {
          alert('Report updated successfully by Administrator!');
        } else {
          alert('Corrections saved and submitted to Admin for review. Report is now locked.');
          setAllowEmployeeEdit(false);
          setReportStatus('under_review');
        }
      } else {
        // CREATE new report
        const created = await propertyValuationAPI.saveFullValuation({
          ...payload,
          ...(kgnCaseId ? { report_number: kgnCaseId } : {}),
          status: 'under_review',
          allow_employee_edit: false,
        });
        if (created?.report_number) setKgnCaseId(created.report_number);
        alert(`Valuation report submitted! KGN Case ID: ${created?.report_number || kgnCaseId || 'Generated'}`);
      }
    } catch (error) {
      console.error('Error submitting form:', error);
      alert(`Error submitting form: ${error.message || 'Please try again.'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const formContextValue = {
    formData,
    setFormData,
    updateField,
    updateTableRow,
    addTableRow,
    removeTableRow,
    updatePhoto,
    addPhotoRow,
    removePhotoRow,
    addPhotoGroup,
    removePhotoGroup,
    updatePhotoGroupNote,
    addPhotoToGroup,
    addPhotosToGroup,
    removePhotoFromGroup,
    updatePhotoInGroup,
    tabConfig,
  };

  return (
    <FormContext.Provider value={formContextValue}>
      <div className={styles.layoutWrapper}>
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <div className={styles.rightSide}>
          <Header onMenuToggle={toggleSidebar} />

          <main className={styles.mainScrollArea}>
            <div className={styles.contentPadding}>

              {/* ── Status & Access Banners ── */}
              {isEditMode && isLockedForUser && (
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px',
                  background: '#fef2f2', border: '1.5px solid #ef4444',
                  borderRadius: '10px', padding: '12px 18px', marginBottom: '16px', flexWrap: 'wrap',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <Lock size={22} color="#dc2626" />
                    <div>
                      <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#dc2626' }}>
                        Report Locked for Editing
                      </div>
                      <div style={{ fontSize: '0.84rem', color: '#7f1d1d' }}>
                        This report is submitted and locked. If you need to make corrections, please contact your Administrator to grant edit access.
                      </div>
                    </div>
                  </div>
                  <span style={{ fontSize: '0.78rem', background: '#fee2e2', color: '#991b1b', padding: '5px 12px', borderRadius: '6px', fontWeight: 700 }}>
                    Report #{editReportId} · Read-Only
                  </span>
                </div>
              )}

              {isEditMode && isAdmin && (
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px',
                  background: '#faf5ff', border: '1.5px solid #c084fc',
                  borderRadius: '10px', padding: '12px 18px', marginBottom: '16px', flexWrap: 'wrap',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <ShieldCheck size={22} color="#7e22ce" />
                    <div>
                      <div style={{ fontSize: '0.94rem', fontWeight: 700, color: '#7e22ce' }}>
                        Administrator Full Edit Access
                      </div>
                      <div style={{ fontSize: '0.84rem', color: '#6b21a8' }}>
                        You have full authority to modify any part of this valuation report at any time.
                      </div>
                    </div>
                  </div>
                  <a
                    href="/admin/reports"
                    style={{
                      fontSize: '0.82rem',
                      background: '#7e22ce',
                      color: '#ffffff',
                      padding: '6px 14px',
                      borderRadius: '6px',
                      textDecoration: 'none',
                      fontWeight: 600,
                    }}
                  >
                    ← Back to Admin Reports
                  </a>
                </div>
              )}

              {isEditMode && !isAdmin && !isLockedForUser && (
                <div style={{
                  display: 'flex', alignItems: 'center', gap: '10px',
                  background: '#fff7ed', border: '1.5px solid #f97316',
                  borderRadius: '10px', padding: '12px 18px', marginBottom: '16px', flexWrap: 'wrap',
                }}>
                  <Unlock size={22} color="#ea580c" />
                  <div>
                    <div style={{ fontSize: '0.94rem', fontWeight: 700, color: '#c2410c' }}>
                      Correction Mode Active (Unlocked by Admin)
                    </div>
                    <div style={{ fontSize: '0.84rem', color: '#9a3412' }}>
                      Administrator has granted you temporary access to make corrections. When you click Submit Corrections, this report will automatically re-lock for administrative review.
                    </div>
                  </div>
                </div>
              )}
              {/* Navigation Tabs */}
              <div className={styles.tabsContainer}>
                {tabs.map((tab) => (
                  <button
                    key={tab}
                    className={`${styles.tabBtn} ${activeTab === tab ? styles.activeTab : ''}`}
                    onClick={() => setActiveTab(tab)}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: '12px', marginBottom: '20px', flexWrap: 'wrap', alignItems: 'center' }}>
                <button type="button" className={styles.blueBtn} onClick={fillSampleData}>
                  Fill Sample Data
                </button>
                <button
                  type="button"
                  onClick={clearForm}
                  style={{
                    background: 'transparent',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-muted)',
                    padding: '8px 16px',
                    borderRadius: 'var(--border-radius)',
                    cursor: 'pointer',
                    fontFamily: 'var(--font-body)',
                    fontSize: '0.9rem',
                  }}
                >
                  Clear Form
                </button>

                {isEditMode && (
                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={isSubmitting || isLockedForUser}
                    style={{
                      background: isLockedForUser ? '#94a3b8' : isAdmin ? '#7e22ce' : '#ea580c',
                      color: '#ffffff',
                      border: 'none',
                      padding: '8px 18px',
                      borderRadius: 'var(--border-radius)',
                      cursor: isLockedForUser ? 'not-allowed' : 'pointer',
                      fontWeight: 600,
                      fontSize: '0.9rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      marginLeft: 'auto',
                      boxShadow: '0 2px 4px rgba(0,0,0,0.08)',
                    }}
                  >
                    {isSubmitting ? (
                      'Saving...'
                    ) : isLockedForUser ? (
                      <>
                        <Lock size={16} /> Report Locked (Contact Admin)
                      </>
                    ) : isAdmin ? (
                      <>
                        <ShieldCheck size={16} /> Save Changes (Admin)
                      </>
                    ) : (
                      <>
                        <Unlock size={16} /> Submit Corrections
                      </>
                    )}
                  </button>
                )}
              </div>

              <div ref={tabContentRef} style={{ width: '100%' }}>
                {/* TAB 1: INSTITUTION DETAILS */}
                {activeTab === "Institution Details" && (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
                      <h1 className={styles.pageTitle}>Institution Details</h1>
                      {renderMasterConfigBar()}
                    </div>
                    {tabConfig.tab1.institution && (
                      <div className={styles.card}>
                        <div className={styles.formGrid}>
                          <InputGroup label="Financial Institution" placeholder="Financial Institution" section="institutionDetails" field="bank_name" />
                          <InputGroup label="Branch Name" placeholder="Branch Name" section="institutionDetails" field="branch_name" />
                          <InputGroup label="Valuer / Engineer / Institution Name" placeholder="Valuer/engineer/institution name" section="institutionDetails" field="vendor_engineer_institution_name" />
                          <InputGroup label="Contact Number" placeholder="Number" section="institutionDetails" field="vendor_contact_number" />
                          <InputGroup label="Site Engineer Name" placeholder="Site engineer name" section="institutionDetails" field="site_engineer_name" />
                          <InputGroup label="Contact Number" placeholder="Number" section="institutionDetails" field="site_engineer_contact_number" />
                        </div>
                      </div>
                    )}

                    {tabConfig.tab1.basic && (
                      <>
                        <h2 className={styles.sectionHeading}>Basic Details</h2>
                        <p className={styles.subHeading}>Loan Application Details</p>

                        <div className={styles.card}>
                      <div className={styles.formGrid}>
                        <InputGroup label="Loan Application ID" placeholder="Loan Application ID" section="institutionDetails" field="loan_application_id" />
                        <InputGroup label="Product / Loan Type" placeholder="Product / Loan Type" section="institutionDetails" field="product_loan_type" />
                        <InputGroup label="Applicant Name" placeholder="Applicant Name" section="institutionDetails" field="applicant_name" />
                        <InputGroup label="Contact Number" placeholder="Number" section="institutionDetails" field="applicant_contact_number" />
                        <InputGroup label="Property Owner / Document Holder Name" placeholder="Property Owner / Document Holder Name" section="institutionDetails" field="property_owner_name" />
                        <InputGroup label="Contact Number" placeholder="Number" section="institutionDetails" field="property_owner_contact_number" />
                        <InputGroup label="Person Met At Site" placeholder="Person Met At Site" section="institutionDetails" field="person_met_at_site" />
                        <InputGroup label="Contact Number" placeholder="Number" section="institutionDetails" field="person_met_contact_number" />
                        <InputGroup label="Relationship With Applicant" placeholder="Relationship With Applicant" section="institutionDetails" field="relationship_with_applicant" />

                        <div>
                          <label className={styles.label}>Property Holding Type</label>
                          <div className={styles.radioGroup}>
                            <Radio label="Free Hold" name="holding" value="freehold" section="institutionDetails" field="property_holding_type" />
                            <Radio label="Lease Hold" name="holding" value="lease_hold" section="institutionDetails" field="property_holding_type" />
                            <Radio label="Mortgaged" name="holding" value="mortgaged" section="institutionDetails" field="property_holding_type" />
                            <Radio label="Development Authority" name="holding" value="development_authority" section="institutionDetails" field="property_holding_type" />
                          </div>
                        </div>

                        <div>
                          <label className={styles.label}>Property Type</label>
                          <div className={styles.radioGroup}>
                            <Radio label="Vacant Land" name="type" value="vacant_land" section="institutionDetails" field="property_type" />
                            <Radio label="Residential" name="type" value="residential" section="institutionDetails" field="property_type" />
                            <Radio label="Commercial" name="type" value="commercial" section="institutionDetails" field="property_type" />
                            <Radio label="Institutional" name="type" value="institutional" section="institutionDetails" field="property_type" />
                            <Radio label="Industrial" name="type" value="industrial" section="institutionDetails" field="property_type" />
                            <Radio label="Mixed" name="type" value="mixed" section="institutionDetails" field="property_type" />
                            <Radio label="Others" name="type" value="others" section="institutionDetails" field="property_type" />
                          </div>
                          {formData.institutionDetails?.property_type === 'others' && (
                            <div style={{ marginTop: '14px', width: '100%', maxWidth: '400px' }}>
                              <InputGroup
                                label="Specify Property Type"
                                placeholder="Enter property type manually"
                                section="institutionDetails"
                                field="other_property_type"
                              />
                            </div>
                          )}
                        </div>

                        <InputGroup label="Property Sub Type" placeholder="Property Sub Type" section="institutionDetails" field="property_sub_type" />
                        <InputGroup label="Date Of Inspection" placeholder="Date Of Inspection" isDate section="institutionDetails" field="date_of_inspection" />
                        <InputGroup label="Date Of Report" placeholder="Date Of Report" isDate section="institutionDetails" field="date_of_report" />
                      </div>
                    </div>
                      </>
                    )}

                    <h2 className={styles.sectionHeading}>Verified Documents:</h2>
                    {(formData.verifiedDocuments && formData.verifiedDocuments.length > 0
                      ? formData.verifiedDocuments
                      : [{ type_of_document: '', document_number: '', execution_date: '', expiry_date: '', in_favour_of: '', approval_authority: '' }]
                    ).map((doc, idx) => (
                      <div key={idx} className={styles.card} style={{ marginBottom: '16px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                          <span style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--accent-primary, #C9A84C)' }}>
                            Document #{idx + 1}
                          </span>
                          {(formData.verifiedDocuments?.length > 1) && (
                            <button
                              type="button"
                              onClick={() => removeTableRow('verifiedDocuments', idx)}
                              style={{
                                background: 'rgba(239, 68, 68, 0.1)',
                                border: '1px solid rgba(239, 68, 68, 0.3)',
                                color: '#ef4444',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                fontSize: '0.82rem',
                                padding: '4px 10px',
                                borderRadius: '6px',
                                fontWeight: 500,
                              }}
                              title="Remove Document"
                            >
                              <Trash2 size={14} /> Remove
                            </button>
                          )}
                        </div>
                        <div className={styles.formGrid}>
                          <div className={styles.inputStack}>
                            <label className={styles.label}>Type of Document</label>
                            <div className={styles.fieldWrapper}>
                              <input
                                type="text"
                                placeholder="Enter Document Name (e.g. Sale Deed, Patta, EC)"
                                className={styles.inputField}
                                value={doc.type_of_document || ''}
                                onChange={(e) => {
                                  updateTableRow('verifiedDocuments', idx, 'type_of_document', e.target.value);
                                  if (idx === 0) updateField('institutionDetails', 'type_of_document', e.target.value);
                                }}
                              />
                            </div>
                          </div>

                          <div className={styles.inputStack}>
                            <label className={styles.label}>Document Number</label>
                            <div className={styles.fieldWrapper}>
                              <input
                                type="text"
                                placeholder="Enter Document Number"
                                className={styles.inputField}
                                value={doc.document_number || ''}
                                onChange={(e) => {
                                  updateTableRow('verifiedDocuments', idx, 'document_number', e.target.value);
                                  if (idx === 0) updateField('institutionDetails', 'document_number', e.target.value);
                                }}
                              />
                            </div>
                          </div>

                          <div className={styles.inputStack}>
                            <label className={styles.label}>Execution Date</label>
                            <div className={styles.fieldWrapper}>
                              <input
                                type="date"
                                placeholder="dd-mm-yyyy"
                                className={styles.inputField}
                                value={doc.execution_date || ''}
                                onChange={(e) => {
                                  updateTableRow('verifiedDocuments', idx, 'execution_date', e.target.value);
                                  if (idx === 0) updateField('institutionDetails', 'execution_date', e.target.value);
                                }}
                              />
                            </div>
                          </div>

                          <div className={styles.inputStack}>
                            <label className={styles.label}>Expiry Date</label>
                            <div className={styles.fieldWrapper}>
                              <input
                                type="date"
                                placeholder="dd-mm-yyyy"
                                className={styles.inputField}
                                value={doc.expiry_date || ''}
                                onChange={(e) => {
                                  updateTableRow('verifiedDocuments', idx, 'expiry_date', e.target.value);
                                  if (idx === 0) updateField('institutionDetails', 'expiry_date', e.target.value);
                                }}
                              />
                            </div>
                          </div>

                          <div className={styles.inputStack}>
                            <label className={styles.label}>In Favour Of</label>
                            <div className={styles.fieldWrapper}>
                              <input
                                type="text"
                                placeholder="In Favour Of"
                                className={styles.inputField}
                                value={doc.in_favour_of || ''}
                                onChange={(e) => {
                                  updateTableRow('verifiedDocuments', idx, 'in_favour_of', e.target.value);
                                  if (idx === 0) updateField('institutionDetails', 'in_favour_of', e.target.value);
                                }}
                              />
                            </div>
                          </div>

                          <div className={styles.inputStack}>
                            <label className={styles.label}>Approval Authority</label>
                            <div className={styles.fieldWrapper}>
                              <input
                                type="text"
                                placeholder="Enter Approval Authority"
                                className={styles.inputField}
                                value={doc.approval_authority || ''}
                                onChange={(e) => {
                                  updateTableRow('verifiedDocuments', idx, 'approval_authority', e.target.value);
                                  if (idx === 0) updateField('institutionDetails', 'approval_authority', e.target.value);
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', marginTop: '16px', paddingBottom: '30px' }}>
                      <div style={{ alignSelf: 'flex-start' }}>
                        <button
                          type="button"
                          className={styles.blueBtn}
                          onClick={() => addTableRow('verifiedDocuments', {
                            type_of_document: '',
                            document_number: '',
                            execution_date: '',
                            expiry_date: '',
                            in_favour_of: '',
                            approval_authority: '',
                          })}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}
                        >
                          <Plus size={16} /> Add Document
                        </button>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', width: '100%' }}>
                        <button className={styles.nextBtn} onClick={handleNext}>Save <ChevronRight size={20} /></button>
                      </div>
                    </div>
                  </>
                )}

                {/* TAB 2: PROPERTY */}
                {activeTab === "Property" && (
                  <>
                    <h1 className={styles.pageTitle}>Property Identification Details</h1>
                    <div className={styles.formBody}>
                      {(tabConfig.tab2.docs || tabConfig.tab2.actual || tabConfig.tab2.plan) && (
                        <div className={styles.card}>
                          <div className={styles.formGrid}>
                            {tabConfig.tab2.docs && (
                              <>
                                <InputGroup label="Address (As per Documents)" placeholder="Address (As per Documents)" section="propertyIdentification" field="address_as_per_documents" fullWidth />
                                <div></div>
                              </>
                            )}
                            {tabConfig.tab2.actual && (
                              <>
                                <InputGroup label="Address As Per Actual Site" placeholder="Address As Per Actual Site" section="propertyIdentification" field="address_as_per_actual_site" fullWidth />
                                <div></div>
                              </>
                            )}
                            {tabConfig.tab2.plan && (
                              <>
                                <InputGroup label="Address As Per Plan" placeholder="Address As Per Plan" section="propertyIdentification" field="address_as_per_plan" fullWidth />
                                <div></div>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '-8px', marginBottom: '12px', paddingRight: '4px' }}>
                        <button
                          type="button"
                          onClick={() => setShowPropertyDetails(prev => !prev)}
                          title={showPropertyDetails ? 'Collapse' : 'Add more property details'}
                          style={{
                            background: showPropertyDetails ? 'rgba(201,168,76,0.18)' : 'rgba(201,168,76,0.09)',
                            border: '2px solid #C9A84C',
                            color: '#C9A84C',
                            borderRadius: '50%',
                            width: '36px',
                            height: '36px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            fontSize: '1.5rem',
                            fontWeight: '700',
                            lineHeight: 1,
                            transition: 'all 0.2s ease',
                            flexShrink: 0,
                          }}
                        >
                          {showPropertyDetails ? '\u2212' : '+'}
                        </button>
                      </div>

                      {showPropertyDetails && (
                        <div className={styles.card}>
                          <div className={styles.formGrid}>
                            <InputGroup label="Survey Number" placeholder="Enter" section="propertyIdentification" field="survey_number" />
                            <InputGroup label="Plot No / Flat No" placeholder="Enter" section="propertyIdentification" field="plot_no_flat_no" />
                            <InputGroup label="LPM / Approval No" placeholder="Enter" section="propertyIdentification" field="lpm_approval_no" />
                            <InputGroup label="Door No" placeholder="Enter" section="propertyIdentification" field="door_no" />
                            <InputGroup label="Assessment No" placeholder="Enter" section="propertyIdentification" field="assessment_no" />
                            <InputGroup label="Landmark" placeholder="Enter" section="propertyIdentification" field="landmark" />
                            <InputGroup label="Locality Name" placeholder="Enter" section="propertyIdentification" field="locality_name" />
                            <InputGroup label="Grama Polam" placeholder="Enter" section="propertyIdentification" field="grama_polam" />
                            <InputGroup label="Jurisdiction" placeholder="Enter" section="propertyIdentification" field="jurisdiction" />
                            <InputGroup label="Taluka" placeholder="Enter" section="propertyIdentification" field="taluka" />
                            <InputGroup label="Mandal" placeholder="Enter" section="propertyIdentification" field="mandal" />
                            <InputGroup label="District" placeholder="Enter" section="propertyIdentification" field="district" />
                            <SelectField
                              label="State"
                              section="propertyIdentification"
                              field="state"
                              options={[
                                { value: '', label: 'Select' },
                                { value: 'Tamil Nadu', label: 'Tamil Nadu' },
                                { value: 'Karnataka', label: 'Karnataka' },
                                { value: 'Kerala', label: 'Kerala' },
                                { value: 'Andhra Pradesh', label: 'Andhra Pradesh' },
                              ]}
                            />
                            <InputGroup label="Pincode" placeholder="Enter" section="propertyIdentification" field="pincode" />
                          </div>
                        </div>
                      )}

                      <h2 className={styles.sectionHeading}>Configuration Options</h2>
                      <div className={styles.card}>
                        <div className={styles.formGrid}>
                          <SelectField
                            label="Property / Unit Configuration"
                            section="propertyIdentification"
                            field="configuration"
                            options={[
                              { value: '', label: 'Select Configuration' },
                              { value: '1 BHK', label: '1 BHK' },
                              { value: '2 BHK', label: '2 BHK' },
                              { value: '3 BHK', label: '3 BHK' },
                              { value: '4 BHK', label: '4 BHK' },
                              { value: 'Duplex', label: 'Duplex' },
                              { value: 'Independent House', label: 'Independent House' },
                              { value: 'Commercial', label: 'Commercial Shop / Office' },
                              { value: 'Open Plot', label: 'Open Plot' },
                              { value: 'others', label: 'Others (Manual Entry)' },
                            ]}
                          />
                          {formData.propertyIdentification?.configuration === 'others' && (
                            <InputGroup label="Custom Configuration" placeholder="Enter configuration..." section="propertyIdentification" field="other_configuration" />
                          )}
                          <InputGroup label="No. of Bedrooms" placeholder="e.g. 2" type="number" section="propertyIdentification" field="bedrooms" />
                          <InputGroup label="No. of Bathrooms / Toilets" placeholder="e.g. 2" type="number" section="propertyIdentification" field="bathrooms" />
                          <InputGroup label="No. of Kitchens" placeholder="e.g. 1" type="number" section="propertyIdentification" field="kitchens" />
                          <InputGroup label="No. of Halls / Living" placeholder="e.g. 1" type="number" section="propertyIdentification" field="halls" />
                          <InputGroup label="No. of Balconies" placeholder="e.g. 1" type="number" section="propertyIdentification" field="balconies" />
                        </div>
                      </div>

                      <h2 className={styles.sectionHeading}>Approval Details</h2>
                      <div className={styles.card}>
                        <div className={styles.radioList}>
                          <RadioYesNo label="Layout Plan Available?" section="propertyIdentification" field="layout_plan_available" />
                          <RadioYesNo label="Construction Plan Available?" section="propertyIdentification" field="construction_plan_available" />
                          <RadioYesNo label="Plan Validity" section="propertyIdentification" field="plan_validity" />
                          <InputGroup label="Approving Authority" placeholder="Enter authority" section="propertyIdentification" field="approving_authority" />

                        </div>
                      </div>

                      <div className={styles.footerActions}>
                        <button className={styles.nextBtn} onClick={handleNext}>Save <ChevronRight size={18} /></button>
                      </div>
                    </div>
                  </>
                )}

                {/* TAB 3: SCHEDULE */}
                {activeTab === "Schedule" && (
                  <>
                    <h1 className={styles.pageTitle}>Demarcation Details</h1>
                    <div className={styles.card}>
                      <BoundaryTable />
                    </div>

                    <h2 className={styles.sectionHeading} style={{ fontSize: '1.5rem', marginTop: '10px', marginBottom: '20px' }}>Construction Details</h2>
                    <div className={styles.card}>
                      <div className={styles.formGrid}>
                        <SelectField label="Construction Type" section="scheduleDetails" field="construction_type" options={[{ value: '', label: 'Select' }, { value: 'framed', label: 'Framed' }, { value: 'load_bearing', label: 'Load Bearing' }, { value: 'timber_wooden', label: 'Timber / Wooden' }, { value: 'stone', label: 'Stone' }, { value: 'others', label: 'Others' }]} />
                        {formData.scheduleDetails?.construction_type === 'others' && (
                          <div className={styles.inputStack}>
                            <label className={styles.label}>Construction Type (Others)</label>
                            <div className={styles.fieldWrapper}>
                              <input
                                type="text"
                                placeholder="Please specify construction type"
                                className={styles.inputField}
                                value={formData.scheduleDetails?.other_construction_type || ''}
                                onChange={(e) => updateField('scheduleDetails', 'other_construction_type', e.target.value)}
                              />
                            </div>
                          </div>
                        )}
                        <SelectField label="Roof Type" section="scheduleDetails" field="roof_type" options={[{ value: '', label: 'Select' }, { value: 'flat', label: 'Flat' }, { value: 'sloped', label: 'Sloped' }, { value: 'rcc_roof', label: 'RCC Roof' }, { value: 'iron_mtr', label: 'Iron Mtr' }, { value: 'wooden_mtr', label: 'Wooden Mtr' }, { value: 'cc_mtr', label: 'CC Mtr' }, { value: 'acc_shed', label: 'ACC Shed' }, { value: 'gi_sheets', label: 'GI Sheets' }, { value: 'others', label: 'Others' }]} />
                        {formData.scheduleDetails?.roof_type === 'others' && (
                          <div className={styles.inputStack}>
                            <label className={styles.label}>Roof Type (Others)</label>
                            <div className={styles.fieldWrapper}>
                              <input
                                type="text"
                                placeholder="Please specify roof type"
                                className={styles.inputField}
                                value={formData.scheduleDetails?.other_roof_type || ''}
                                onChange={(e) => updateField('scheduleDetails', 'other_roof_type', e.target.value)}
                              />
                            </div>
                          </div>
                        )}
                        <SelectField label="Flooring Type" section="scheduleDetails" field="flooring_type" options={[{ value: '', label: 'Select' }, { value: 'granite', label: 'Granite' }, { value: 'marble', label: 'Marble' }, { value: 'vertified_tiles', label: 'Vertified Tiles' }, { value: 'ceramic_tiles', label: 'Ceramic Tiles' }, { value: 'tiles', label: 'Tiles' }, { value: 'concrete_flooring', label: 'Concrete Flooring' }, { value: 'emanuel_flooring', label: 'Emanuel Flooring' }, { value: 'others', label: 'Others' }]} />
                        {formData.scheduleDetails?.flooring_type === 'others' && (
                          <div className={styles.inputStack}>
                            <label className={styles.label}>Flooring Type (Others)</label>
                            <div className={styles.fieldWrapper}>
                              <input
                                type="text"
                                placeholder="Please specify flooring type"
                                className={styles.inputField}
                                value={formData.scheduleDetails?.other_flooring_type || ''}
                                onChange={(e) => updateField('scheduleDetails', 'other_flooring_type', e.target.value)}
                              />
                            </div>
                          </div>
                        )}
                        <SelectField label="Stair Type" section="scheduleDetails" field="stair_type" options={[{ value: '', label: 'Select' }, { value: 'cast_in_situ', label: 'Cast-in-situ' }, { value: 'metal', label: 'Metal' }, { value: 'cast_in_situ_metal', label: 'Cast-in-situ Metal' }, { value: 'stones', label: 'Stones' }, { value: 'timber', label: 'Timber' }, { value: 'glass', label: 'Glass' }, { value: 'not_applicable', label: 'Not Applicable' }, { value: 'others', label: 'Others' }]} />
                        {formData.scheduleDetails?.stair_type === 'others' && (
                          <div className={styles.inputStack}>
                            <label className={styles.label}>Stair Type (Others)</label>
                            <div className={styles.fieldWrapper}>
                              <input
                                type="text"
                                placeholder="Please specify stair type"
                                className={styles.inputField}
                                value={formData.scheduleDetails?.other_stair_type || ''}
                                onChange={(e) => updateField('scheduleDetails', 'other_stair_type', e.target.value)}
                              />
                            </div>
                          </div>
                        )}
                        <InputGroup label="No. of Floors Approved" placeholder="Enter" section="scheduleDetails" field="no_of_floors_approved" />
                        <InputGroup label="No. of Floors Existing" placeholder="Enter" section="scheduleDetails" field="no_of_floors_existing" />
                        <SelectField label="Construction Quality" section="scheduleDetails" field="construction_quality" options={[{ value: '', label: 'Select' }, { value: 'Excellent', label: 'Excellent' }, { value: 'Good', label: 'Good' }, { value: 'Average', label: 'Average' }, { value: 'Poor', label: 'Poor' }]} />
                        <SelectField label="Maintenance of Property" section="scheduleDetails" field="maintenance_of_property" options={[{ value: '', label: 'Select' }, { value: 'Excellent', label: 'Excellent' }, { value: 'Good', label: 'Good' }, { value: 'Average', label: 'Average' }, { value: 'Poor', label: 'Poor' }]} />
                      </div>
                    </div>

                    <div className={styles.card} style={{ marginTop: '20px' }}>
                      <div className={styles.formGrid}>
                        <SelectField label="Occupancy Status" section="scheduleDetails" field="occupancy_status" options={[{ value: '', label: 'Select' }, { value: 'fully_occupied', label: 'Fully Occupied' }, { value: 'partly_occupied', label: 'Partly Occupied' }, { value: 'occupied', label: 'Occupied' }, { value: 'vacant', label: 'Vacant' }]} />
                        <InputGroup label="Occupant Details" placeholder="Input / Textarea" section="scheduleDetails" field="occupant_details" />
                        <SelectField
                          label="Class of Locality"
                          section="scheduleDetails"
                          field="class_of_locality"
                          options={[
                            { value: '', label: 'Select' },
                            { value: 'Prime', label: 'Prime' },
                            { value: 'High', label: 'High' },
                            { value: 'Middle', label: 'Middle' },
                            { value: 'Low', label: 'Low' },
                            { value: 'others', label: 'Others' },
                          ]}
                        />
                        {(formData.scheduleDetails?.class_of_locality === 'others' ||
                          formData.scheduleDetails?.class_of_locality === 'Others' ||
                          (Boolean(formData.scheduleDetails?.class_of_locality) &&
                            !['prime', 'high', 'middle', 'low', ''].some((k) =>
                              String(formData.scheduleDetails?.class_of_locality).toLowerCase().includes(k)
                            ))) && (
                            <div className={styles.inputStack}>
                              <label className={styles.label}>Class of Locality (Others)</label>
                              <div className={styles.fieldWrapper}>
                                <input
                                  type="text"
                                  placeholder="Please specify class of locality"
                                  className={styles.inputField}
                                  value={
                                    formData.scheduleDetails?.other_class_of_locality ||
                                    (!['others', 'Others'].includes(formData.scheduleDetails?.class_of_locality)
                                      ? formData.scheduleDetails?.class_of_locality || ''
                                      : '')
                                  }
                                  onChange={(e) => updateField('scheduleDetails', 'other_class_of_locality', e.target.value)}
                                />
                              </div>
                            </div>
                          )}
                        <InputGroup label="Number of Floors Valued" placeholder="Enter" section="scheduleDetails" field="number_of_floors" />
                      </div>
                    </div>

                    <div className={styles.footerActions}>
                      <button className={styles.nextBtn} onClick={handleNext}>Save <ChevronRight size={18} /></button>
                    </div>
                  </>
                )}

                {/* TAB 4: INFRASTRUCTURE */}
                {activeTab === "Infrastructure" && (
                  <>
                    <h1 className={styles.pageTitle}>Infrastructure Details</h1>
                    <div className={styles.card}>
                      <div className={styles.formGrid}>
                        <div className={styles.inputStack}><RadioYesNo label="Land Locked" section="infrastructureDetails" field="land_locked" /></div>
                        <div></div>
                        <InputGroup label="Description" placeholder="Enter" section="infrastructureDetails" field="land_locked_description" fullWidth />
                        <InputGroup label="Number of Roads" placeholder="Enter" section="infrastructureDetails" field="number_of_roads" />
                        <div></div>

                        {(() => {
                          const rawRoads = formData.infrastructureDetails?.number_of_roads;
                          const parsedRoads = parseInt(rawRoads, 10);
                          const totalRoads = (rawRoads === '0' || parsedRoads === 0)
                            ? 0
                            : (Number.isNaN(parsedRoads) ? 1 : Math.max(1, Math.min(10, parsedRoads)));

                          return Array.from({ length: totalRoads }, (_, idx) => {
                            const roadNum = idx + 1;
                            const accessField = roadNum === 1 ? 'type_of_access' : `type_of_access_${roadNum}`;
                            const dirField = roadNum === 1 ? 'road_direction' : `road_direction_${roadNum}`;
                            const approachField = roadNum === 1 ? 'approach_road_type' : `approach_road_type_${roadNum}`;
                            const otherApproachField = roadNum === 1 ? 'other_approach_road_type' : `other_approach_road_type_${roadNum}`;
                            const widthField = roadNum === 1 ? 'road_width_ft' : `road_width_ft_${roadNum}`;
                            const isOther = formData.infrastructureDetails?.[approachField] === 'others';

                            return (
                              <React.Fragment key={roadNum}>
                                {totalRoads > 1 && (
                                  <div
                                    className={styles.fullWidth}
                                    style={{
                                      marginTop: idx === 0 ? '5px' : '15px',
                                      marginBottom: '5px',
                                      padding: '8px 12px',
                                      background: 'rgba(201, 168, 76, 0.08)',
                                      borderLeft: '3px solid var(--primary-gold, #C9A84C)',
                                      borderRadius: '4px',
                                      fontWeight: '600',
                                      fontSize: '0.9rem',
                                      color: 'var(--text-primary)',
                                    }}
                                  >
                                    Road {roadNum} Details
                                  </div>
                                )}
                                <SelectField
                                  label={totalRoads > 1 ? `Type of Access (Road ${roadNum})` : "Type of Access"}
                                  section="infrastructureDetails"
                                  field={accessField}
                                  options={accessOptions}
                                />
                                <SelectField
                                  label={totalRoads > 1 ? `Direction (Road ${roadNum})` : "Direction"}
                                  section="infrastructureDetails"
                                  field={dirField}
                                  options={directionOptions}
                                />
                                <SelectField
                                  label={totalRoads > 1 ? `Approach Road Type to Property (Road ${roadNum})` : "Approach Road Type to Property"}
                                  section="infrastructureDetails"
                                  field={approachField}
                                  options={approachRoadOptions}
                                />
                                <InputGroup
                                  label={totalRoads > 1 ? `Road Width (ft) (Road ${roadNum})` : "Road Width (ft)"}
                                  placeholder="Enter"
                                  section="infrastructureDetails"
                                  field={widthField}
                                />
                                {isOther && (
                                  <div className={`${styles.inputStack} ${styles.fullWidth}`}>
                                    <label className={styles.label}>
                                      Approach Road Type to Property (Others{totalRoads > 1 ? ` - Road ${roadNum}` : ''})
                                    </label>
                                    <div className={styles.fieldWrapper}>
                                      <input
                                        type="text"
                                        placeholder="Please specify approach road type"
                                        className={styles.inputField}
                                        value={formData.infrastructureDetails?.[otherApproachField] || ''}
                                        onChange={(e) => updateField('infrastructureDetails', otherApproachField, e.target.value)}
                                      />
                                    </div>
                                  </div>
                                )}
                              </React.Fragment>
                            );
                          });
                        })()}

                        <InputGroup label="Number of Lifts" placeholder="Enter" section="infrastructureDetails" field="number_of_lifts" />
                        <div className={styles.inputStack}><RadioYesNo label="Electricity" section="infrastructureDetails" field="electricity" /></div>
                        <div className={styles.inputStack}><RadioYesNo label="Water" section="infrastructureDetails" field="water" /></div>
                        <div className={styles.inputStack}><RadioYesNo label="Drainage Connection" section="infrastructureDetails" field="drainage_connection" /></div>
                      </div>
                    </div>
                    <div className={styles.footerActions}>
                      <button className={styles.nextBtn} onClick={handleNext}>Save <ChevronRight size={18} /></button>
                    </div>
                  </>
                )}

                {/* TAB 5: TECHNICAL */}
                {activeTab === "Technical" && (
                  <>
                    <h1 className={styles.pageTitle}>Technical Details</h1>
                    <MeasurementMatchingCard
                      title="Land Measurements & Matching Status"
                      sectionKey="landMeasurements"
                      showDescriptionBox={true}
                      showNoteBox={true}
                      noteLabel="Note : Apartment case (just reflection)"
                    />

                    <MeasurementMatchingCard
                      title="Building Measurements & Matching Status"
                      sectionKey="buildingMeasurements"
                      showDescriptionBox={true}
                      showNoteBox={false}
                      showBuildingSpecs={true}
                    />
                    <ValueReferenceSection
                      title="Land Value Reference"
                      sectionKey="landValueReferences"
                    />
                    <ValueReferenceSection
                      title="Building Value Reference"
                      sectionKey="buildingValueReferences"
                    />
                    <div className={styles.card}>
                      <h2 className={styles.sectionHeading}>Technical Remarks</h2>
                      <TextAreaField label="Technical Assessment" section="technicalDetails" field="technical_assessment" placeholder="Enter technical assessment details" />
                    </div>
                    <div className={styles.footerActions}>
                      <button className={styles.nextBtn} onClick={handleNext}>Save <ChevronRight size={18} /></button>
                    </div>
                  </>
                )}

                {/* TAB 6: PROPERTY MARKET VALUE */}
                {activeTab === "Property Market Value" && (
                  <>
                    <h1 className={styles.pageTitle} style={{ marginBottom: '5px' }}>Property Market Value Assessment</h1>
                    <p className={styles.subHeading} style={{ marginBottom: '20px' }}>Land Extent Valuation:</p>
                    <div className={styles.card} style={{ padding: '20px', marginBottom: '40px' }}>
                      <LandExtentTable isGuideline={false} />
                      <h2 className={styles.sectionHeading} style={{ fontSize: '1.2rem', marginTop: '10px', marginBottom: '14px' }}>Structure Valuation:</h2>
                      <StructureValuationTable />
                      <h2 className={styles.sectionHeading} style={{ fontSize: '1.2rem', marginTop: '10px', marginBottom: '15px' }}>Amenities Valuation:</h2>
                      <AmenitiesTable />
                    </div>

                    {tabConfig.tab6.guideline && (
                      <>
                        <h1 className={styles.pageTitle} style={{ marginBottom: '5px', marginTop: '40px' }}>Property Guideline Value Assessment:</h1>
                        <p className={styles.subHeading} style={{ marginBottom: '20px' }}>Land Extent Valuation:</p>
                        <div className={styles.card} style={{ padding: '20px' }}>
                          <LandExtentTable isGuideline={true} />
                        </div>
                      </>
                    )}
                    <div className={styles.footerActions}>
                      <button className={styles.nextBtn} onClick={handleNext}>Save <ChevronRight size={18} /></button>
                    </div>
                  </>
                )}

                {/* TAB 7: FINAL VALUATION */}
                {activeTab === "Final Valuation" && (
                  <>
                    <h1 className={styles.pageTitle}>Final Valuation</h1>

                    <div className={styles.card}>
                      <h2 className={styles.sectionHeading}>Final Values</h2>
                      <FinalValuationAutoFields />
                    </div>

                    <div className={styles.card}>
                      <h2 className={styles.sectionHeading}>Engineer Details</h2>
                      <EngineerDetailsFields />
                    </div>

                    <div className={styles.footerActions}>
                      <button className={styles.nextBtn} onClick={handleNext}>Save <ChevronRight size={18} /></button>
                    </div>
                  </>
                )}

                {/* TAB 8: LOCATION */}
                {activeTab === "Location" && (
                  <>
                    <h1 className={styles.pageTitle}>Location Details</h1>
                    <div className={styles.card}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
                        <h2 className={styles.sectionHeading} style={{ margin: 0 }}>Gps Co-Ordinates:</h2>
                        <button
                          type="button"
                          disabled={locatingGps}
                          onClick={() => {
                            if (typeof window === 'undefined' || !navigator.geolocation) {
                              alert('Geolocation is not supported by your browser.');
                              return;
                            }
                            setLocatingGps(true);
                            setGpsAccuracyNote('Fetching high-accuracy GPS location...');
                            let bestPos = null;
                            let finished = false;
                            let watchId = null;
                            let timerId = null;

                            const finish = (pos) => {
                              if (finished) return;
                              finished = true;
                              if (watchId !== null) navigator.geolocation.clearWatch(watchId);
                              if (timerId) clearTimeout(timerId);
                              setLocatingGps(false);

                              if (pos) {
                                const lat = pos.coords.latitude.toFixed(6);
                                const lng = pos.coords.longitude.toFixed(6);
                                const acc = Math.round(pos.coords.accuracy || 0);
                                updateField('locationDetails', 'latitude', lat);
                                updateField('locationDetails', 'longitude', lng);
                                if (acc > 500) {
                                  const km = (acc / 1000).toFixed(1);
                                  setGpsAccuracyNote(`⚠️ Approximate network/IP location (±${km} km). If on desktop/Wi-Fi without GPS, drag the map pin or enter coordinates manually.`);
                                } else {
                                  setGpsAccuracyNote(`✓ Location locked (±${acc} m accuracy)`);
                                }
                              }
                            };

                            watchId = navigator.geolocation.watchPosition(
                              (pos) => {
                                if (!bestPos || pos.coords.accuracy < bestPos.coords.accuracy) {
                                  bestPos = pos;
                                }
                                if (pos.coords.accuracy <= 30) {
                                  finish(pos);
                                }
                              },
                              (err) => {
                                if (bestPos) {
                                  finish(bestPos);
                                  return;
                                }
                                finished = true;
                                if (watchId !== null) navigator.geolocation.clearWatch(watchId);
                                if (timerId) clearTimeout(timerId);
                                setLocatingGps(false);
                                setGpsAccuracyNote('');
                                console.warn('Geolocation error:', err);
                                alert('Unable to retrieve location automatically. Please allow location permission or select on map.');
                              },
                              { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
                            );

                            timerId = setTimeout(() => {
                              if (bestPos) {
                                finish(bestPos);
                              } else if (!finished) {
                                finished = true;
                                if (watchId !== null) navigator.geolocation.clearWatch(watchId);
                                setLocatingGps(false);
                                setGpsAccuracyNote('');
                                alert('Location request timed out. Please select on map or enter coordinates manually.');
                              }
                            }, 5000);
                          }}
                          style={{
                            padding: '6px 14px',
                            borderRadius: '8px',
                            fontSize: '0.8rem',
                            fontWeight: '600',
                            background: 'rgba(59, 130, 246, 0.15)',
                            color: '#60a5fa',
                            border: '1px solid rgba(59, 130, 246, 0.3)',
                            cursor: locatingGps ? 'wait' : 'pointer',
                            opacity: locatingGps ? 0.7 : 1,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                          }}
                          title="Fetch device GPS coordinates"
                        >
                          <span>{locatingGps ? '⏳ Locating...' : '📍 Get Current Location'}</span>
                        </button>
                      </div>
                      {gpsAccuracyNote && (
                        <div style={{ fontSize: '0.78rem', marginBottom: '10px', color: gpsAccuracyNote.startsWith('⚠️') ? '#d97706' : '#059669', fontWeight: 500 }}>
                          {gpsAccuracyNote}
                        </div>
                      )}
                      <div className={styles.formGrid}>
                        <InputGroup label="Latitude" placeholder="Enter Latitude" section="locationDetails" field="latitude" />
                        <InputGroup label="Longitude" placeholder="Enter Longitude" section="locationDetails" field="longitude" />
                      </div>

                      {/* — Interactive Map Picker — */}
                      <div style={{ marginTop: '18px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                          <span style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--primary-gold, #B8860B)', fontFamily: 'var(--font-heading)' }}>
                            📍 Select on Map
                          </span>
                          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            Click anywhere on the map or drag the pin to set coordinates
                          </span>
                        </div>
                        <MapPicker
                          lat={formData.locationDetails?.latitude || ''}
                          lng={formData.locationDetails?.longitude || ''}
                          onChange={(lat, lng) => {
                            updateField('locationDetails', 'latitude', lat);
                            updateField('locationDetails', 'longitude', lng);
                          }}
                        />
                        {(formData.locationDetails?.latitude || formData.locationDetails?.longitude) && (
                          <div style={{ marginTop: '8px', fontSize: '0.82rem', color: '#64748b', display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                            <span>📍 Lat: <strong style={{ color: 'var(--primary-gold, #B8860B)' }}>{formData.locationDetails?.latitude || '—'}</strong></span>
                            <span>📍 Lng: <strong style={{ color: 'var(--primary-gold, #B8860B)' }}>{formData.locationDetails?.longitude || '—'}</strong></span>
                          </div>
                        )}
                      </div>

                      <h2 className={styles.sectionHeading} style={{ marginTop: '20px' }}>Manual Gps Co-Ordinates:</h2>
                      <div className={styles.formGrid}>
                        <InputGroup label="Latitude" placeholder="Enter Latitude" section="locationDetails" field="manual_latitude" />
                        <InputGroup label="Longitude" placeholder="Enter Longitude" section="locationDetails" field="manual_longitude" />
                      </div>
                    </div>
                    <div className={styles.footerActions}>
                      <button className={styles.nextBtn} onClick={handleNext}>Save <ChevronRight size={18} /></button>
                    </div>
                  </>
                )}

                {/* ---------------------------------------------------
                TAB 9: CHARACTERISTICS (UPDATED)
            --------------------------------------------------- */}
                {activeTab === "Characteristics" && (
                  <>
                    <h1 className={styles.pageTitle}>Characteristics of Property Specifications</h1>
                    {(tabConfig.tab9.characteristics || tabConfig.tab9.ndma || tabConfig.tab9.remarks) && (
                      <div className={styles.card}>
                        {tabConfig.tab9.characteristics && (
                          <>
                            <h2 className={styles.sectionHeading} style={{ fontSize: '1.2rem', marginBottom: '15px' }}>Property Characteristics</h2>
                            <div className={styles.formGrid}>
                              <InputGroup label="Joint Wall – Direction" placeholder="Enter" section="propertyCharacteristics" field="joint_wall_direction" />
                              <InputGroup label="Joint Slab – Direction" placeholder="Enter" section="propertyCharacteristics" field="joint_slab_direction" />
                              <InputGroup label="FSI" placeholder="Enter" section="propertyCharacteristics" field="fsi" />
                              <InputGroup label="Nearest Railway Station (Km)" placeholder="Enter" section="propertyCharacteristics" field="nearest_railway_station_km" />
                              <InputGroup label="Nearest Bus Station (Km)" placeholder="Enter" section="propertyCharacteristics" field="nearest_bus_station_km" />
                              <InputGroup label="Nearest Connecting Road (Km)" placeholder="Enter" section="propertyCharacteristics" field="nearest_connecting_road_km" />
                              <InputGroup label="Distance From City Centre" placeholder="Enter (Km)" section="propertyCharacteristics" field="distance_from_city_centre_km" />
                              <InputGroup label="Distance From Branch" placeholder="Enter (Km)" section="propertyCharacteristics" field="distance_from_branch_km" />
                              <SelectField label="Valuation Methodology" section="propertyCharacteristics" field="valuation_methodology" options={[{ value: '', label: 'Select' }, { value: 'market', label: 'Market Comparison' }, { value: 'income', label: 'Income Approach' }, { value: 'cost', label: 'Cost Approach' }]} />
                              <SelectField label="Risk Of Demolition" section="propertyCharacteristics" field="risk_of_demolition" options={[{ value: '', label: 'Select' }, { value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }]} />
                              <RadioYesNo label="Negative Area As Per Local" section="propertyCharacteristics" field="negative_area_as_per_local" />
                              <SelectField label="Development Of Vicinity/Surroundings" section="propertyCharacteristics" field="development_of_vicinity" options={[{ value: '', label: 'Select' }, { value: 'developing', label: 'Developing' }, { value: 'developed', label: 'Fully Developed' }, { value: 'underdeveloped', label: 'Underdeveloped' }]} />
                              <InputGroup label="Habitation Around The Property (%)" placeholder="Enter %" section="propertyCharacteristics" field="habitation_around_property_percent" />
                              <SelectField label="Availability of Local Transport" section="propertyCharacteristics" field="availability_of_local_transport" options={[{ value: '', label: 'Select' }, { value: 'good', label: 'Good' }, { value: 'average', label: 'Average' }, { value: 'poor', label: 'Poor' }]} />
                              <SelectField label="Level of Land with Topographical Conditions" section="propertyCharacteristics" field="level_of_land" options={[{ value: '', label: 'Select' }, { value: 'flat', label: 'Flat' }, { value: 'sloped', label: 'Sloped' }, { value: 'hilly', label: 'Hilly' }, { value: 'undulating', label: 'Undulating' }]} />
                              <InputGroup label="Setback Deviation (%)" placeholder="Enter %" section="propertyCharacteristics" field="setback_deviation_percent" />
                              <InputGroup label="Vertical Deviation" placeholder="Enter" section="propertyCharacteristics" field="vertical_deviation" />
                              <RadioYesNo label="Structure Confirming to Safety (Load Resistance)" section="propertyCharacteristics" field="structure_confirming_to_safety" />
                            </div>
                          </>
                        )}

                        {tabConfig.tab9.ndma && (
                          <>
                            <h2 className={styles.sectionHeading} style={{ fontSize: '1.2rem', marginTop: tabConfig.tab9.characteristics ? '25px' : 0, marginBottom: '15px' }}>NDMA Parameters</h2>
                            <div className={styles.formGrid}>
                              <InputGroup label="Nature of Building / Wing" placeholder="Enter" section="ndmaParameters" field="nature_of_building" />
                              <SelectField label="Shape of Building" section="ndmaParameters" field="shape_of_building" options={[{ value: '', label: 'Select' }, { value: 'regular', label: 'Regular' }, { value: 'irregular', label: 'Irregular' }, { value: 'l-shape', label: 'L-Shape' }, { value: 't-shape', label: 'T-Shape' }]} />
                              <InputGroup label="Concrete Grade" placeholder="e.g. M-20" section="ndmaParameters" field="concrete_grade" />
                              <SelectField label="Roof Type" section="ndmaParameters" field="roof_type" options={[{ value: '', label: 'Select' }, { value: 'mtr', label: 'MTR' }, { value: 'flat', label: 'Flat RCC' }, { value: 'sloped', label: 'Sloped' }, { value: 'sheet', label: 'Sheet' }]} />
                              <SelectField label="Soil Strata" section="ndmaParameters" field="soil_strata" options={[{ value: '', label: 'Select' }, { value: 'hard', label: 'Hard' }, { value: 'medium', label: 'Medium' }, { value: 'soft', label: 'Soft' }]} />
                              <SelectField label="Seismic Zone" section="ndmaParameters" field="seismic_zone" options={[{ value: '', label: 'Select' }, { value: 'zone2', label: 'Zone II' }, { value: 'zone3', label: 'Zone III' }, { value: 'zone4', label: 'Zone IV' }, { value: 'zone5', label: 'Zone V' }]} />
                            </div>
                          </>
                        )}

                        {tabConfig.tab9.remarks && (() => {
                          const pc = formData.propertyCharacteristics || {};
                          const remarksList = Array.isArray(pc.remarks_list) && pc.remarks_list.length > 0
                            ? pc.remarks_list
                            : [pc.others_remarks || ''];

                          const updateRemarksList = (nextList) => {
                            const joined = nextList.map((r) => String(r || '').trim()).filter(Boolean).join('\n');
                            setFormData((prev) => ({
                              ...prev,
                              propertyCharacteristics: {
                                ...prev.propertyCharacteristics,
                                remarks_list: nextList,
                                others_remarks: joined,
                              },
                            }));
                          };

                          return (
                            <div style={{ marginTop: (tabConfig.tab9.characteristics || tabConfig.tab9.ndma) ? '22px' : 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', gap: '10px' }}>
                                <label className={styles.label} style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700 }}>
                                  Remarks
                                </label>
                                <button
                                  type="button"
                                  onClick={() => updateRemarksList([...remarksList, ''])}
                                  title="Add important or conditional remark"
                                  style={{
                                    width: '32px',
                                    height: '32px',
                                    borderRadius: '50%',
                                    background: 'var(--gradient-gold, linear-gradient(135deg, #C9A84C 0%, #E0C77D 100%))',
                                    color: '#1a1a1a',
                                    border: 'none',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: 'pointer',
                                    boxShadow: '0 2px 8px rgba(201, 168, 76, 0.35)',
                                    flexShrink: 0,
                                  }}
                                >
                                  <Plus size={18} strokeWidth={2.5} />
                                </button>
                              </div>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                {remarksList.map((remarkText, rIdx) => (
                                  <div key={rIdx} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                    {remarksList.length > 1 && (
                                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                        <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--primary-gold, #B8860B)' }}>
                                          Remark #{rIdx + 1}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => updateRemarksList(remarksList.filter((_, i) => i !== rIdx))}
                                          style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                            padding: '3px 8px',
                                            borderRadius: '6px',
                                            border: '1px solid rgba(239, 68, 68, 0.35)',
                                            background: 'rgba(239, 68, 68, 0.08)',
                                            color: '#ef4444',
                                            fontSize: '0.75rem',
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                          }}
                                        >
                                          <Trash2 size={12} />
                                          <span>Remove</span>
                                        </button>
                                      </div>
                                    )}
                                    <textarea
                                      className={styles.textarea}
                                      rows={3}
                                      placeholder={rIdx === 0 ? 'Enter any important or conditional remarks...' : `Enter remark #${rIdx + 1}...`}
                                      value={remarkText}
                                      onChange={(e) => {
                                        const next = remarksList.map((item, i) => (i === rIdx ? e.target.value : item));
                                        updateRemarksList(next);
                                      }}
                                      style={{ width: '100%' }}
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    )}

                    <div className={styles.footerActions}>
                      <button className={styles.nextBtn} onClick={handleNext}>Save <ChevronRight size={18} /></button>
                    </div>
                  </>
                )}

                {/* TAB 10: PHOTOS */}
                {activeTab === "Photos" && (
                  <>
                    {/* Repeatable Photo Graphs Sections with Photos Card */}
                    <PhotoGroupSectionList />

                    {/* Print / Draw Tab */}
                    <div className={styles.card}>
                      <h2 className={styles.sectionHeading}>Print Tab</h2>
                      <p className={styles.subHeading} style={{ marginBottom: '12px' }}>To Draw Any Thing With Hand</p>
                      <div className={styles.drawingCanvasWrapper}>
                        <DrawingCanvas />
                      </div>
                    </div>

                    {/* Remarks */}
                    {(() => {
                      const pr = formData.photoRemarks || {};
                      const extraRemarks = Array.isArray(pr.extra_remarks) ? pr.extra_remarks : [];

                      const updateExtraRemarks = (nextList) => {
                        setFormData((prev) => ({
                          ...prev,
                          photoRemarks: {
                            ...prev.photoRemarks,
                            extra_remarks: nextList,
                          },
                        }));
                      };

                      return (
                        <div className={styles.card}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', gap: '10px' }}>
                            <h2 className={styles.sectionHeading} style={{ margin: 0 }}>Remarks</h2>
                            <button
                              type="button"
                              onClick={() => updateExtraRemarks([...extraRemarks, ''])}
                              title="Add important or conditional remark"
                              style={{
                                width: '34px',
                                height: '34px',
                                borderRadius: '50%',
                                background: 'var(--gradient-gold, linear-gradient(135deg, #C9A84C 0%, #E0C77D 100%))',
                                color: '#1a1a1a',
                                border: 'none',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                                boxShadow: '0 2px 8px rgba(201, 168, 76, 0.35)',
                                flexShrink: 0,
                              }}
                            >
                              <Plus size={18} strokeWidth={2.5} />
                            </button>
                          </div>
                          <TextOrImageField
                            label=""
                            textField="remarks"
                            imageField="remarks_image"
                            placeholder="Enter remarks here..."
                            isTextarea
                            rows={4}
                            sectionOverride="photoRemarks"
                          />
                          {extraRemarks.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '14px' }}>
                              {extraRemarks.map((remarkText, rIdx) => (
                                <div key={rIdx} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--primary-gold, #B8860B)' }}>
                                      Additional / Conditional Remark #{rIdx + 2}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => updateExtraRemarks(extraRemarks.filter((_, i) => i !== rIdx))}
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        padding: '3px 8px',
                                        borderRadius: '6px',
                                        border: '1px solid rgba(239, 68, 68, 0.35)',
                                        background: 'rgba(239, 68, 68, 0.08)',
                                        color: '#ef4444',
                                        fontSize: '0.75rem',
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                      }}
                                    >
                                      <Trash2 size={12} />
                                      <span>Remove</span>
                                    </button>
                                  </div>
                                  <textarea
                                    className={styles.textarea}
                                    rows={3}
                                    placeholder="Enter important or conditional remark..."
                                    value={remarkText}
                                    onChange={(e) => {
                                      const next = extraRemarks.map((item, i) => (i === rIdx ? e.target.value : item));
                                      updateExtraRemarks(next);
                                    }}
                                    style={{ width: '100%' }}
                                  />
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Signatures */}
                    <div className={styles.card}>
                      <h2 className={styles.sectionHeading}>Signatures</h2>
                      <div className={styles.formGrid}>
                        <SignatureField label="Signature Of Inspector" section="signatures" field="signature_inspector" />
                        <SignatureField label="Signature Of Engineer" section="signatures" field="signature_engineer" />
                        <SignatureField label="Signature Of Institution" section="signatures" field="signature_institution" />
                      </div>
                    </div>

                    {/* Final Value Chart */}
                    <div className={styles.card}>
                      <h2 className={styles.sectionHeading}>Final Value Chart</h2>
                      <div style={{ overflowX: 'auto' }}>
                        <FinalValueChartTable />
                      </div>
                    </div>

                    {/* Declaration */}
                    <div className={styles.card}>
                      <h2 className={styles.sectionHeading}>DECLARATION</h2>
                      <ul style={{ listStyle: 'disc', paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        <li style={{ fontSize: '0.95rem', color: 'var(--text-primary)', lineHeight: '1.7' }}>
                          Kgn and the site engineer/service provider partner certify that they have no direct or indirect interest in the appraisal of the property.
                        </li>
                        <li style={{ fontSize: '0.95rem', color: 'var(--text-primary)', lineHeight: '1.7' }}>
                          The property was inspected by our authorised representative in the presence of owner&apos;s representative, and the information provided in the report is accurate to the best of our knowledge and in accordance with the financial institution&apos;s or the property owner&apos;s documents (We did not do any due diligence on the documents that were provided to us for this valuation).
                        </li>
                        <li style={{ fontSize: '0.95rem', color: 'var(--text-primary)', lineHeight: '1.7' }}>
                          The FAIR MARKET VALUE in the report is based on market feedback on similar properties as of the date of Valuation. Financial institutions and clients are free to obtain independent advice. The fair market value of properties/locations may fluctuates due to future market conditions and scenarios, requiring periodic analysis.
                        </li>
                        <li style={{ fontSize: '0.95rem', color: 'var(--text-primary)', lineHeight: '1.7' }}>
                          Legal considerations are beyond the scope of valuation and report does not certify the ownership or title of property or physical/legal possession of the property that has been valued therefore financial firm or client should independently verify authenticity of all title &amp; other documents.
                        </li>
                        <li style={{ fontSize: '0.95rem', color: 'var(--text-primary)', lineHeight: '1.7' }}>
                          Compliance with statutory regulations pertaining to mortgage or property loans is the responsibility of the lending institutions. Legal Opinion/considerations on the subject property is also the responsibility of lending institution.
                        </li>
                      </ul>
                    </div>

                    <div className={styles.footerActions}>
                      <button
                        className={styles.nextBtn}
                        onClick={handleSubmit}
                        disabled={isSubmitting || isLockedForUser}
                        style={{
                          opacity: isLockedForUser ? 0.6 : 1,
                          cursor: isLockedForUser ? 'not-allowed' : 'pointer',
                          background: isLockedForUser ? '#94a3b8' : undefined,
                        }}
                      >
                        {isSubmitting ? (
                          'Submitting...'
                        ) : isLockedForUser ? (
                          <>
                            <Lock size={16} style={{ marginRight: '6px' }} /> Report Locked (Contact Admin)
                          </>
                        ) : isEditMode ? (
                          isAdmin ? (
                            'Update Report (Admin)'
                          ) : (
                            'Submit Corrections'
                          )
                        ) : (
                          'Submit'
                        )}{' '}
                        <ChevronRight size={18} />
                      </button>
                    </div>
                  </>
                )}
              </div>

            </div>
            <Footer />
          </main>
        </div>
      </div>
    </FormContext.Provider>
  );
};

/* ---------------------------------------------------
    INTERNAL REUSABLE COMPONENTS
--------------------------------------------------- */

/* Dual-mode field: Text typing OR Picture upload */
const TextOrImageField = ({ label, textField, imageField, placeholder, isTextarea = false, rows = 4, sectionOverride }) => {
  const { formData, setFormData, updateField } = useFormContext();
  const [mode, setMode] = useState('text'); // 'text' | 'picture'
  const fileInputRef = React.useRef(null);

  const section = sectionOverride || 'finalValuation';

  const textValue = formData[section]?.[textField] ?? '';
  const imageValue = formData[section]?.[imageField] ?? '';
  const imagesListKey = `${imageField}s`;
  const imagesList = Array.isArray(formData[section]?.[imagesListKey])
    ? formData[section][imagesListKey]
    : (imageValue ? [imageValue] : []);

  const updateImagesList = (nextList) => {
    setFormData((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        [imagesListKey]: nextList,
        [imageField]: nextList[0] || '',
      },
    }));
  };

  const handleImageUpload = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;

    Promise.all(
      files.map(
        (file) =>
          new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (ev) => resolve(ev.target.result);
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
          })
      )
    ).then((results) => {
      const valid = results.filter(Boolean);
      if (valid.length > 0) {
        updateImagesList([...imagesList, ...valid]);
      }
    });
  };

  const tabStyle = (active) => ({
    padding: '5px 16px',
    fontSize: '0.8rem',
    fontWeight: 600,
    cursor: 'pointer',
    border: 'none',
    borderRadius: '6px',
    background: active ? 'var(--gradient-gold, linear-gradient(135deg,#C9A84C,#E0C77D))' : 'rgba(255,255,255,0.06)',
    color: active ? '#1a1a1a' : 'var(--text-secondary)',
    transition: 'all 0.2s ease',
  });

  return (
    <div style={{ marginBottom: '18px' }}>
      {/* Label + tab switcher */}
      {label && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
          <label className={styles.label} style={{ margin: 0 }}>{label}</label>
          <div style={{ display: 'inline-flex', gap: '4px', padding: '3px', borderRadius: '8px', background: 'rgba(255,255,255,0.06)', border: '1px solid var(--border-color)' }}>
            <button type="button" style={tabStyle(mode === 'text')} onClick={() => setMode('text')}>
              ✏️ Text
            </button>
            <button type="button" style={tabStyle(mode === 'picture')} onClick={() => setMode('picture')}>
              🖼️ Picture
            </button>
          </div>
        </div>
      )}
      {!label && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '8px' }}>
          <div style={{ display: 'inline-flex', gap: '4px', padding: '3px', borderRadius: '8px', background: 'rgba(255,255,255,0.06)', border: '1px solid var(--border-color)' }}>
            <button type="button" style={tabStyle(mode === 'text')} onClick={() => setMode('text')}>
              ✏️ Text
            </button>
            <button type="button" style={tabStyle(mode === 'picture')} onClick={() => setMode('picture')}>
              🖼️ Picture
            </button>
          </div>
        </div>
      )}

      {/* Text mode */}
      {mode === 'text' && (
        isTextarea ? (
          <textarea
            className={styles.textarea}
            placeholder={placeholder}
            rows={rows}
            value={textValue}
            onChange={(e) => updateField(section, textField, e.target.value)}
          />
        ) : (
          <div className={styles.fieldWrapper}>
            <input
              type="text"
              placeholder={placeholder}
              className={styles.inputField}
              value={textValue}
              onChange={(e) => updateField(section, textField, e.target.value)}
            />
          </div>
        )
      )}

      {/* Picture mode */}
      {mode === 'picture' && (
        <div>
          {imagesList.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
              {imagesList.map((imgSrc, imgIdx) => (
                <div key={imgIdx} style={{ position: 'relative', display: 'inline-block', maxWidth: '100%' }}>
                  <img
                    src={imgSrc}
                    alt={`${label || 'Uploaded Image'} ${imgIdx + 1}`}
                    style={{ maxWidth: '220px', maxHeight: '220px', borderRadius: '8px', border: '1px solid var(--border-color)', objectFit: 'contain', display: 'block' }}
                  />
                  <button
                    type="button"
                    onClick={() => updateImagesList(imagesList.filter((_, i) => i !== imgIdx))}
                    title="Remove image"
                    style={{ position: 'absolute', top: '6px', right: '6px', width: '26px', height: '26px', borderRadius: '50%', background: 'rgba(239,68,68,0.85)', border: 'none', color: '#fff', cursor: 'pointer', fontWeight: 700, fontSize: '0.9rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div
              onClick={() => fileInputRef.current?.click()}
              style={{ border: '2px dashed rgba(201,168,76,0.5)', borderRadius: '10px', padding: '32px 20px', textAlign: 'center', cursor: 'pointer', background: 'rgba(201,168,76,0.04)', transition: 'border-color 0.2s ease' }}
              onMouseEnter={(e) => e.currentTarget.style.borderColor = '#C9A84C'}
              onMouseLeave={(e) => e.currentTarget.style.borderColor = 'rgba(201,168,76,0.5)'}
            >
              <div style={{ fontSize: '2rem', marginBottom: '8px' }}>📷</div>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}>Click to upload image(s)</p>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '4px 0 0' }}>Select one or multiple (PNG, JPG, WEBP)</p>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            style={{ display: 'none' }}
            onChange={handleImageUpload}
          />
          {imagesList.length > 0 && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              style={{ marginTop: '10px', fontSize: '0.82rem', fontWeight: 600, color: 'var(--primary-gold,#C9A84C)', background: 'rgba(201,168,76,0.1)', border: '1px solid rgba(201,168,76,0.4)', borderRadius: '6px', padding: '6px 12px', cursor: 'pointer' }}
            >
              + Add More Pictures
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/* Engineer Details section with per-field Text / Picture toggle */
const EngineerDetailsFields = () => {
  const { formData, setFormData, updateField } = useFormContext();

  // ---- Engineer Photo upload handler ----
  const engineerPhotoRef = useRef(null);
  const handleEngineerPhoto = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      updateField('finalValuation', 'engineer_photo', ev.target.result);
    };
    reader.readAsDataURL(file);
  };
  const engineerPhoto = formData.finalValuation?.engineer_photo || '';

  return (
    <>
      {/* Row 1: Engineer Name + Signature Date */}
      <div className={styles.formGrid} style={{ marginBottom: '18px' }}>
        <TextOrImageField
          label="Engineer Name"
          textField="valuer_name"
          imageField="valuer_name_image"
          placeholder="Enter engineer name"
        />
        <div className={styles.inputStack}>
          <label className={styles.label}>Signature Date</label>
          <div className={styles.fieldWrapper}>
            <input
              type="date"
              className={styles.inputField}
              value={formData.finalValuation?.report_date ?? ''}
              onChange={(e) => updateField('finalValuation', 'report_date', e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Row 2: Engineer Contact Number + Engineer Photo */}
      <div className={styles.formGrid} style={{ marginBottom: '18px', alignItems: 'flex-start' }}>
        {/* Contact Phone */}
        <div className={styles.inputStack}>
          <label className={styles.label}>Engineer Contact Number</label>
          <div className={styles.fieldWrapper}>
            <input
              type="tel"
              placeholder="Enter contact number"
              className={styles.inputField}
              value={formData.finalValuation?.engineer_contact || ''}
              onChange={(e) => updateField('finalValuation', 'engineer_contact', e.target.value)}
            />
          </div>
        </div>

        {/* Engineer Photo */}
        <div className={styles.inputStack}>
          <label className={styles.label}>Engineer Photo</label>
          <div
            onClick={() => engineerPhotoRef.current?.click()}
            style={{
              position: 'relative',
              width: '100%',
              minHeight: '130px',
              borderRadius: '10px',
              border: engineerPhoto ? '2px solid rgba(184,134,11,0.4)' : '2px dashed rgba(184,134,11,0.3)',
              background: engineerPhoto ? 'transparent' : 'rgba(184,134,11,0.03)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              overflow: 'hidden',
            }}
          >
            {engineerPhoto ? (
              <>
                <img
                  src={engineerPhoto}
                  alt="Engineer"
                  style={{ width: '100%', height: '130px', objectFit: 'cover', borderRadius: '8px' }}
                />
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); updateField('finalValuation', 'engineer_photo', ''); }}
                  style={{
                    position: 'absolute', top: '6px', right: '6px',
                    background: 'rgba(220,38,38,0.85)', color: '#fff',
                    border: 'none', borderRadius: '50%',
                    width: '24px', height: '24px',
                    fontSize: '14px', cursor: 'pointer', lineHeight: '24px', textAlign: 'center',
                  }}
                >×</button>
              </>
            ) : (
              <div style={{ textAlign: 'center', color: 'var(--primary-gold, #B8860B)', padding: '16px' }}>
                <div style={{ fontSize: '2rem', marginBottom: '6px' }}>📷</div>
                <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>Click to upload photo</div>
                <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '4px' }}>JPG / PNG</div>
              </div>
            )}
            <input
              ref={engineerPhotoRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={handleEngineerPhoto}
            />
          </div>
        </div>
      </div>

      {/* Engineer Remarks — full width */}
      <TextOrImageField
        label="Engineer Remarks"
        textField="valuer_remarks"
        imageField="valuer_remarks_image"
        placeholder="Enter engineer remarks"
        isTextarea
        rows={4}
      />
    </>
  );
};

const InputGroup = ({ label, placeholder, isDate, fullWidth, type = "text", section, field }) => {
  const { formData, setFormData, updateField } = useFormContext();
  const [internalVal, setInternalVal] = useState('');
  const hasBinding = Boolean(section && field);
  const value = hasBinding ? (formData[section]?.[field] ?? '') : internalVal;

  return (
    <div className={`${styles.inputStack} ${fullWidth ? styles.fullWidth : ''}`}>
      <label className={styles.label}>{label}</label>
      <div className={styles.fieldWrapper}>
        <input
          type={isDate ? "date" : type}
          placeholder={placeholder}
          className={styles.inputField}
          value={value}
          onChange={(e) => {
            if (hasBinding) {
              updateField(section, field, e.target.value);
            } else {
              setInternalVal(e.target.value);
            }
          }}
        />
      </div>
    </div>
  );
};

const SelectField = ({ label, section, field, options, fullWidth }) => {
  const { formData, setFormData, updateField } = useFormContext();
  const rawValue = formData[section]?.[field] ?? '';
  let matchedOpt = options.find((opt) => String(opt.value).toLowerCase() === String(rawValue).toLowerCase());

  if (!matchedOpt && rawValue && field === 'class_of_locality') {
    const rawLower = String(rawValue).toLowerCase().trim();
    if (rawLower.includes('prime')) matchedOpt = options.find((opt) => opt.value.toLowerCase() === 'prime');
    else if (rawLower.includes('high')) matchedOpt = options.find((opt) => opt.value.toLowerCase() === 'high');
    else if (rawLower.includes('middle')) matchedOpt = options.find((opt) => opt.value.toLowerCase() === 'middle');
    else if (rawLower.includes('low')) matchedOpt = options.find((opt) => opt.value.toLowerCase() === 'low');
    else matchedOpt = options.find((opt) => opt.value.toLowerCase() === 'others');
  }

  const value = matchedOpt ? matchedOpt.value : rawValue;

  return (
    <div className={`${styles.inputStack} ${fullWidth ? styles.fullWidth : ''}`}>
      <label className={styles.label}>{label}</label>
      <div className={styles.selectWrapper}>
        <select
          className={styles.select}
          value={value}
          onChange={(e) => updateField(section, field, e.target.value)}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
        <ChevronDown className={styles.selectIcon} size={18} />
      </div>
    </div>
  );
};

const TextAreaField = ({ label, section, field, placeholder, rows = 4 }) => {
  const { formData, setFormData, updateField } = useFormContext();
  const value = formData[section]?.[field] ?? '';

  return (
    <div className={styles.fullWidth}>
      <label className={styles.label}>{label}</label>
      <textarea
        className={styles.textarea}
        placeholder={placeholder}
        rows={rows}
        value={value}
        onChange={(e) => updateField(section, field, e.target.value)}
      />
    </div>
  );
};

const Radio = ({ label, name, value, section, field }) => {
  const { formData, setFormData, updateField } = useFormContext();
  const checked = formData[section]?.[field] === value;

  return (
    <label className={styles.radioItem}>
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={() => updateField(section, field, value)}
      />
      <span className={styles.customRadio}></span>
      {label}
    </label>
  );
};

const RadioYesNo = ({ label, section, field }) => {
  const { formData, setFormData, updateField } = useFormContext();
  const isYes = Boolean(formData[section]?.[field]);

  return (
    <div className={styles.radioRow}>
      <label className={styles.radioQuestion}>{label}</label>
      <div className={styles.radioOptions}>
        <label className={styles.radioLabel}>
          <input
            type="radio"
            name={`${section}-${field}`}
            checked={isYes}
            onChange={() => updateField(section, field, true)}
          />
          <span className={styles.radioCircle}></span>
          Yes
        </label>
        <label className={styles.radioLabel}>
          <input
            type="radio"
            name={`${section}-${field}`}
            checked={!isYes}
            onChange={() => updateField(section, field, false)}
          />
          <span className={styles.radioCircle}></span>
          No
        </label>
      </div>
    </div>
  );
};

const defaultBuildingSpecCard = () => ({
  id: `bspec_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
  carpet_area: '',
  plinth_area: '',
  built_up_area: '',
  super_built_up_area: '',
  slab_area: '',
  property_age: '',
  residual_age: '',
  description: '',
  document_number: '',
});


// ─── Value Reference Section ────────────────────────────────────────────────
const emptyValueRef = () => ({
  id: `vref_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
  source: '',
  rate_per_sqft: '',
  total_value: '',
  remarks: '',
});

const ValueReferenceSection = ({ title, sectionKey }) => {
  const { formData, setFormData } = useFormContext();

  const refs = React.useMemo(() => {
    const raw = formData.technicalDetails?.[sectionKey];
    if (Array.isArray(raw) && raw.length > 0) return raw;
    return [emptyValueRef()];
  }, [formData.technicalDetails, sectionKey]);

  const syncRefs = (newRefs) => {
    setFormData((prev) => ({
      ...prev,
      technicalDetails: {
        ...prev.technicalDetails,
        [sectionKey]: newRefs,
      },
    }));
  };

  const addRef = () => syncRefs([...refs, emptyValueRef()]);

  const removeRef = (idx) => syncRefs(refs.filter((_, i) => i !== idx));

  const updateRef = (idx, field, value) => {
    syncRefs(refs.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  };

  return (
    <div className={styles.card} style={{ marginBottom: '25px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' }}>
        <h2 className={styles.sectionHeading} style={{ margin: 0 }}>{title}</h2>
        <button
          type="button"
          onClick={addRef}
          title={`Add ${title} entry`}
          style={{
            width: '34px', height: '34px', borderRadius: '50%',
            background: 'var(--gradient-gold, linear-gradient(135deg,#C9A84C 0%,#E0C77D 100%))',
            color: '#1a1a1a', border: 'none', display: 'flex', alignItems: 'center',
            justifyContent: 'center', cursor: 'pointer',
            boxShadow: '0 2px 10px rgba(201,168,76,0.35)', flexShrink: 0,
          }}
          onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.08)')}
          onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
        >
          <Plus size={18} strokeWidth={2.5} />
        </button>
      </div>

      {/* Entries */}
      {refs.map((ref, idx) => (
        <div
          key={ref.id}
          style={{
            border: refs.length > 1 ? '1px solid rgba(201,168,76,0.3)' : undefined,
            borderRadius: '8px',
            padding: refs.length > 1 ? '16px' : '0',
            marginBottom: idx < refs.length - 1 ? '14px' : '0',
            background: refs.length > 1 ? 'rgba(201,168,76,0.03)' : 'transparent',
          }}
        >
          {/* Row header: entry # + remove */}
          {refs.length > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, padding: '2px 10px', borderRadius: '12px', background: 'rgba(201,168,76,0.15)', color: 'var(--primary-gold,#C9A84C)', border: '1px solid rgba(201,168,76,0.3)' }}>
                Entry #{idx + 1}
              </span>
              <button
                type="button"
                onClick={() => removeRef(idx)}
                title="Remove entry"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 10px', borderRadius: '6px', border: '1px solid rgba(239,68,68,0.4)', background: 'rgba(239,68,68,0.08)', color: '#ef4444', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
              >
                <Trash2 size={13} /> Remove
              </button>
            </div>
          )}

          {/* Fields */}
          <div className={styles.formGrid}>
            <div className={styles.inputStack}>
              <label className={styles.label}>Per Sft Value (₹)</label>
              <div className={styles.fieldWrapper}>
                <input
                  type="text"
                  placeholder="Enter per sft value"
                  className={styles.inputField}
                  value={ref.rate_per_sqft ?? ''}
                  onChange={(e) => updateRef(idx, 'rate_per_sqft', e.target.value)}
                  style={{ width: '100%' }}
                />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
// ────────────────────────────────────────────────────────────────────────────
const BuildingSpecificationsSection = () => {
  const { formData, setFormData } = useFormContext();
  const td = formData.technicalDetails || {};

  // Support repeat mode: store cards in td.buildingSpecCards array
  const [cards, setCards] = React.useState(() => {
    if (Array.isArray(td.buildingSpecCards) && td.buildingSpecCards.length > 0) {
      return td.buildingSpecCards.map(c => ({
        ...defaultBuildingSpecCard(),
        ...c,
      }));
    }
    return [{
      ...defaultBuildingSpecCard(),
      description: td.description || '',
      document_number: td.document_number || '',
    }];
  });

  // Sync cards into formData on every change
  const syncCards = (newCards) => {
    setCards(newCards);
    setFormData((prev) => ({
      ...prev,
      technicalDetails: {
        ...prev.technicalDetails,
        buildingSpecCards: newCards,
        // keep top-level fields in sync with first card for backwards compat
        carpet_area: newCards[0]?.carpet_area ?? prev.technicalDetails?.carpet_area ?? '',
        plinth_area: newCards[0]?.plinth_area ?? prev.technicalDetails?.plinth_area ?? '',
        built_up_area: newCards[0]?.built_up_area ?? prev.technicalDetails?.built_up_area ?? '',
        super_built_up_area: newCards[0]?.super_built_up_area ?? prev.technicalDetails?.super_built_up_area ?? '',
        slab_area: newCards[0]?.slab_area ?? prev.technicalDetails?.slab_area ?? '',
        property_age: newCards[0]?.property_age ?? prev.technicalDetails?.property_age ?? '',
        residual_age: newCards[0]?.residual_age ?? prev.technicalDetails?.residual_age ?? '',
        description: newCards[0]?.description ?? prev.technicalDetails?.description ?? '',
        document_number: newCards[0]?.document_number ?? prev.technicalDetails?.document_number ?? '',
      },
    }));
  };

  const updateCard = (cardIdx, field, value) => {
    const updated = cards.map((c, i) => (i === cardIdx ? { ...c, [field]: value } : c));
    syncCards(updated);
  };

  const addCard = () => syncCards([...cards, defaultBuildingSpecCard()]);

  const removeCard = (cardIdx) => {
    if (cards.length <= 1) return;
    syncCards(cards.filter((_, i) => i !== cardIdx));
  };

  const fieldPairs = [
    [{ label: 'Carpet Area', key: 'carpet_area' }, { label: 'Plinth Area', key: 'plinth_area' }],
    [{ label: 'Built-Up Area', key: 'built_up_area' }, { label: 'Super-Built-Up Area', key: 'super_built_up_area' }],
    [{ label: 'Slab Area', key: 'slab_area' }, null],
    [{ label: 'Property Age (years)', key: 'property_age' }, { label: 'Residual Age (years)', key: 'residual_age' }],
  ];

  return (
    <>
      {cards.map((card, cardIdx) => (
        <div
          key={card.id}
          className={styles.card}
          style={{
            marginBottom: '25px',
            padding: '24px',
            border: cards.length > 1 ? '1px solid rgba(201, 168, 76, 0.4)' : undefined,
          }}
        >
          {/* Card header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0 }}>
              <h2 className={styles.sectionHeading} style={{ fontSize: '1.25rem', margin: 0, whiteSpace: 'nowrap' }}>
                Building Specifications
              </h2>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, padding: '3px 10px', borderRadius: '12px', background: 'rgba(201,168,76,0.15)', color: 'var(--primary-gold,#C9A84C)', border: '1px solid rgba(201,168,76,0.35)' }}>
                Floor #{cardIdx + 1}
              </span>
            </div>

            {/* 2 Empty Boxes: 1 for Description, 2 for Document Number */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: '1 1 400px', minWidth: '260px' }}>
              <div style={{ flex: 1, minWidth: '130px' }}>
                <input
                  type="text"
                  placeholder="Description"
                  className={styles.inputField}
                  value={card.description ?? ''}
                  onChange={(e) => updateCard(cardIdx, 'description', e.target.value)}
                  style={{ width: '100%', padding: '8px 14px', fontSize: '0.9rem' }}
                  title="Description"
                />
              </div>
              <div style={{ flex: 1, minWidth: '130px' }}>
                <input
                  type="text"
                  placeholder="Document Number"
                  className={styles.inputField}
                  value={card.document_number ?? ''}
                  onChange={(e) => updateCard(cardIdx, 'document_number', e.target.value)}
                  style={{ width: '100%', padding: '8px 14px', fontSize: '0.9rem' }}
                  title="Document Number"
                />
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0, marginLeft: 'auto' }}>
              {cards.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeCard(cardIdx)}
                  title="Remove this floor"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 12px', borderRadius: '6px', border: '1px solid rgba(239,68,68,0.4)', background: 'rgba(239,68,68,0.08)', color: '#ef4444', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  <Trash2 size={14} /> Remove
                </button>
              )}
              {/* Circular + button for repeat mode */}
              <button
                type="button"
                onClick={addCard}
                title="Add another Floor"
                style={{ width: '38px', height: '38px', borderRadius: '50%', background: 'var(--gradient-gold, linear-gradient(135deg,#C9A84C 0%,#E0C77D 100%))', color: '#1a1a1a', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 2px 10px rgba(201,168,76,0.35)', transition: 'transform 0.15s ease' }}
                onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.08)')}
                onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
              >
                <Plus size={22} strokeWidth={2.5} />
              </button>
            </div>
          </div>

          {/* Area fields in pairs */}
          <div className={styles.formGrid}>
            {fieldPairs.map(([left, right]) => (
              <React.Fragment key={left.key}>
                <div className={styles.inputStack}>
                  <label className={styles.label}>{left.label}</label>
                  <div className={styles.fieldWrapper}>
                    <input
                      type="text"
                      placeholder="Enter"
                      className={styles.inputField}
                      value={card[left.key] ?? ''}
                      onChange={(e) => updateCard(cardIdx, left.key, e.target.value)}
                    />
                  </div>
                </div>
                {right ? (
                  <div className={styles.inputStack}>
                    <label className={styles.label}>{right.label}</label>
                    <div className={styles.fieldWrapper}>
                      <input
                        type="text"
                        placeholder="Enter"
                        className={styles.inputField}
                        value={card[right.key] ?? ''}
                        onChange={(e) => updateCard(cardIdx, right.key, e.target.value)}
                      />
                    </div>
                  </div>
                ) : (
                  <div />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      ))}
    </>
  );
};

const defaultCardState = () => ({
  id: `card_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
  document_name: '',
  shape: 'Regular',
  apartment_case_note: '',
  description: '',
  north: { actual: '', document: '', plan: '', match: false },
  south: { actual: '', document: '', plan: '', match: false },
  east: { actual: '', document: '', plan: '', match: false },
  west: { actual: '', document: '', plan: '', match: false },
});

const MeasurementMatchingCard = ({
  title,
  sectionKey,
  showDescriptionBox = true,
  showNoteBox = (sectionKey === 'landMeasurements'),
  noteLabel = "Note : Apartment case (just reflection)",
  showBuildingSpecs = false,
}) => {
  const { formData, setFormData, tabConfig } = useFormContext();
  const showTab5Actual = tabConfig?.tab5?.actual !== false;
  const showTab5Docs = tabConfig?.tab5?.docs !== false;
  const showTab5Plan = tabConfig?.tab5?.plan !== false;
  const rawSection = formData.technicalDetails?.[sectionKey];

  const cards = React.useMemo(() => {
    if (Array.isArray(rawSection) && rawSection.length > 0) {
      return rawSection.map(c => ({
        ...defaultCardState(),
        ...c,
      }));
    }
    if (rawSection && typeof rawSection === 'object') {
      return [{
        id: rawSection.id || 'card_1',
        document_name: rawSection.document_name || '',
        shape: rawSection.shape || 'Regular',
        apartment_case_note: rawSection.apartment_case_note || '',
        description: rawSection.description || '',
        north: rawSection.north || { actual: '', document: '', plan: '', match: false },
        south: rawSection.south || { actual: '', document: '', plan: '', match: false },
        east: rawSection.east || { actual: '', document: '', plan: '', match: false },
        west: rawSection.west || { actual: '', document: '', plan: '', match: false },
      }];
    }
    return [defaultCardState()];
  }, [rawSection]);

  const updateCards = (newCards) => {
    const firstCard = newCards[0] || defaultCardState();
    const normalized = [...newCards];
    normalized.shape = firstCard.shape;
    normalized.document_name = firstCard.document_name;
    normalized.apartment_case_note = firstCard.apartment_case_note;
    normalized.description = firstCard.description;
    normalized.north = firstCard.north;
    normalized.south = firstCard.south;
    normalized.east = firstCard.east;
    normalized.west = firstCard.west;

    setFormData((prev) => {
      const nextTech = {
        ...prev.technicalDetails,
        apartment_case_note: firstCard.apartment_case_note || prev.technicalDetails?.apartment_case_note || '',
        [sectionKey]: normalized,
      };
      // Clear manual total overrides when card measurements change so auto-sum reflects
      ['total_land_extent_actual', 'total_land_extent_documents', 'total_land_extent_plan',
       'total_building_area_actual', 'total_building_area_documents', 'total_building_area_plan'].forEach((k) => {
        delete nextTech[k];
      });
      return {
        ...prev,
        technicalDetails: nextTech,
      };
    });
  };

  const isBuilding = sectionKey === 'buildingMeasurements' || showBuildingSpecs;
  const extentTitle = isBuilding ? 'Building Area' : 'Land Extent';
  const finalExtentTitle = isBuilding ? 'Final / Total Building Area' : 'Final / Total Land Extent';

  const updateShape = (cardIdx, shape) => {
    const updated = cards.map((c, i) => (i === cardIdx ? { ...c, shape } : c));
    updateCards(updated);
  };

  const updateDocumentName = (cardIdx, document_name) => {
    const updated = cards.map((c, i) => (i === cardIdx ? {
      ...c,
      document_name,
      spec_document_number: document_name,
    } : c));
    updateCards(updated);
  };

  const updateDescription = (cardIdx, description) => {
    const updated = cards.map((c, i) => (i === cardIdx ? {
      ...c,
      description,
    } : c));
    updateCards(updated);
  };

  const updateCardField = (cardIdx, field, val) => {
    const updated = cards.map((c, i) => (i === cardIdx ? { ...c, [field]: val } : c));
    updateCards(updated);
  };

  const updateMeasurement = (cardIdx, dirKey, field, val) => {
    const updated = cards.map((card, i) => {
      if (i !== cardIdx) return card;
      const currentDirData = card[dirKey] || {};
      const newDirData = { ...currentDirData, [field]: val };

      const act = field === 'actual' ? val : (newDirData.actual || '');
      const doc = field === 'document' ? val : (newDirData.document || '');
      const pln = field === 'plan' ? val : (newDirData.plan || '');

      let autoMatch = newDirData.match;
      if (act && (act === doc || act === pln)) {
        autoMatch = true;
      }

      // ── Auto-calculate Land Extent from direction measurements ──────────
      // Formula: Area = (North+South)/2 × (East+West)/2  (works for both regular & irregular)
      const updatedCard = {
        ...card,
        [dirKey]: { ...newDirData, match: autoMatch },
      };

      const dirs = ['north', 'south', 'east', 'west'];
      const getVal = (d, f) => {
        const src = d === dirKey ? newDirData : (updatedCard[d] || {});
        return parseFloat(src[f] || '') || 0;
      };

      const calcArea = (f) => {
        const n = getVal('north', f);
        const s = getVal('south', f);
        const e = getVal('east', f);
        const w = getVal('west', f);
        if ((n || s) && (e || w)) {
          const avgNS = s ? (n + s) / 2 : n;
          const avgEW = w ? (e + w) / 2 : e;
          return (avgNS * avgEW).toFixed(2);
        }
        return '';
      };

      const areaActual    = calcArea('actual');
      const areaDocuments = calcArea('document');
      const areaPlan      = calcArea('plan');

      return {
        ...updatedCard,
        ...(areaActual    !== '' && { [isBuilding ? 'building_area_actual'    : 'land_extent_actual']:    areaActual }),
        ...(areaDocuments !== '' && { [isBuilding ? 'building_area_documents' : 'land_extent_documents']: areaDocuments }),
        ...(areaPlan      !== '' && { [isBuilding ? 'building_area_plan'      : 'land_extent_plan']:      areaPlan }),
      };
    });
    updateCards(updated);
  };

  const toggleMatch = (cardIdx, dirKey) => {
    const updated = cards.map((card, i) => {
      if (i !== cardIdx) return card;
      const currentMatch = Boolean(card[dirKey]?.match);
      return {
        ...card,
        [dirKey]: {
          ...card[dirKey],
          match: !currentMatch,
        },
      };
    });
    updateCards(updated);
  };

  const updateApartmentNote = (cardIdx, val) => {
    const updated = cards.map((card, i) => (i === cardIdx ? { ...card, apartment_case_note: val } : card));
    updateCards(updated);
  };

  const addCard = () => {
    const newCard = defaultCardState();
    updateCards([...cards, newCard]);
  };

  const removeCard = (cardIdx) => {
    if (cards.length <= 1) return;
    const updated = cards.filter((_, i) => i !== cardIdx);
    updateCards(updated);
  };

  const directionsList = [
    { key: 'north', label: 'North' },
    { key: 'south', label: 'South' },
    { key: 'east', label: 'East' },
    { key: 'west', label: 'West' },
  ];

  return (
    <>
      {cards.map((card, cardIdx) => {
        const currentShape = card.shape || 'Regular';

        return (
          <div
            key={card.id || cardIdx}
            className={styles.card}
            style={{
              marginBottom: '25px',
              padding: '24px',
              position: 'relative',
              border: cards.length > 1 ? '1px solid rgba(201, 168, 76, 0.4)' : undefined,
            }}
          >
            {/* Header: Title + Card Counter + Circular + Button & Delete Button */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
                marginBottom: '20px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <h2 className={styles.sectionHeading} style={{ fontSize: '1.25rem', margin: 0 }}>
                  {title}
                </h2>
                {cards.length > 1 && (
                  <span
                    style={{
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      padding: '3px 10px',
                      borderRadius: '12px',
                      background: 'rgba(201, 168, 76, 0.15)',
                      color: 'var(--primary-gold, #C9A84C)',
                      border: '1px solid rgba(201, 168, 76, 0.35)',
                    }}
                  >
                    Document #{cardIdx + 1} {card.document_name ? `(${card.document_name})` : ''}
                  </span>
                )}
              </div>

              {/* Action Buttons: Remove (if > 1) & Circular + Button */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {cards.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeCard(cardIdx)}
                    title="Remove this document card"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '6px 12px',
                      borderRadius: '6px',
                      border: '1px solid rgba(239, 68, 68, 0.4)',
                      background: 'rgba(239, 68, 68, 0.08)',
                      color: '#ef4444',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    <Trash2 size={14} />
                    <span>Remove</span>
                  </button>
                )}

                {/* Circular + Button (as drawn in user screenshot) */}
                <button
                  type="button"
                  onClick={addCard}
                  title="Add one more complete measurement card"
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '50%',
                    background: 'var(--gradient-gold, linear-gradient(135deg, #C9A84C 0%, #E0C77D 100%))',
                    color: '#1a1a1a',
                    border: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    boxShadow: '0 2px 10px rgba(201, 168, 76, 0.35)',
                    transition: 'transform 0.15s ease',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.08)')}
                  onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
                >
                  <Plus size={22} strokeWidth={2.5} />
                </button>
              </div>
            </div>

            {/* Row with Property Shape & Document : Box (as indicated in user screenshot) */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '16px',
                marginBottom: '24px',
                paddingBottom: '16px',
                borderBottom: '1px solid var(--border-color, #e2e8f0)',
              }}
            >
              {/* Property Shape Selector */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <span style={{ fontSize: '0.95rem', color: 'var(--text-secondary, #cbd5e1)', fontWeight: 500 }}>
                  Property Shape:
                </span>
                <div style={{ display: 'inline-flex', borderRadius: '6px', border: '1px solid #14b8a6', overflow: 'hidden' }}>
                  <button
                    type="button"
                    onClick={() => updateShape(cardIdx, 'Regular')}
                    style={{
                      padding: '6px 20px',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      border: 'none',
                      cursor: 'pointer',
                      backgroundColor: currentShape === 'Regular' ? 'rgba(20, 184, 166, 0.25)' : 'transparent',
                      color: currentShape === 'Regular' ? '#2dd4bf' : 'var(--text-muted, #94a3b8)',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    Regular
                  </button>
                  <button
                    type="button"
                    onClick={() => updateShape(cardIdx, 'Irregular')}
                    style={{
                      padding: '6px 20px',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      border: 'none',
                      borderLeft: '1px solid #14b8a6',
                      cursor: 'pointer',
                      backgroundColor: currentShape === 'Irregular' ? 'rgba(20, 184, 166, 0.25)' : 'transparent',
                      color: currentShape === 'Irregular' ? '#2dd4bf' : 'var(--text-muted, #94a3b8)',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    Irregular
                  </button>
                </div>
              </div>

              {/* Description : Box (Added right before Document) */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: '1', minWidth: '220px', maxWidth: '380px' }}>
                <label style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
                  Description :
                </label>
                <input
                  type="text"
                  placeholder="Enter description"
                  className={styles.inputField}
                  value={card.description ?? ''}
                  onChange={(e) => updateDescription(cardIdx, e.target.value)}
                  style={{ width: '100%', padding: '7px 12px' }}
                />
              </div>

              {/* Document : Box */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: '1', minWidth: '220px', maxWidth: '380px' }}>
                <label style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
                  Document :
                </label>
                <input
                  type="text"
                  placeholder="Enter document name / no."
                  className={styles.inputField}
                  value={card.document_name ?? ''}
                  onChange={(e) => updateDocumentName(cardIdx, e.target.value)}
                  style={{ width: '100%', padding: '7px 12px' }}
                />
              </div>
            </div>

            {/* 4 Directions */}
            {directionsList.map(({ key, label }, idx) => {
              const dirData = card[key] || {};
              const isMatch = Boolean(dirData.match);

              return (
                <div
                  key={key}
                  style={{
                    borderBottom: idx < directionsList.length - 1 ? '1px solid var(--border-color, rgba(255, 255, 255, 0.08))' : 'none',
                    paddingBottom: idx < directionsList.length - 1 ? '22px' : '6px',
                    marginBottom: idx < directionsList.length - 1 ? '22px' : '0',
                  }}
                >
                  {/* Header: Direction Name + Toggle Pill */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '12px',
                    }}
                  >
                    <span style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary, #ffffff)' }}>
                      {label}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleMatch(cardIdx, key)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '5px 14px',
                        borderRadius: '20px',
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        color: '#ffffff',
                        backgroundColor: isMatch ? '#16a34a' : '#ea580c',
                        boxShadow: isMatch ? '0 2px 8px rgba(22, 163, 74, 0.35)' : '0 2px 8px rgba(234, 88, 12, 0.35)',
                        transition: 'all 0.2s ease',
                      }}
                    >
                      <span
                        style={{
                          width: '10px',
                          height: '10px',
                          borderRadius: '50%',
                          backgroundColor: '#ffffff',
                          display: 'inline-block',
                        }}
                      />
                      {isMatch ? 'Match' : 'No Match'}
                    </button>
                  </div>

                  {/* 4 Inputs: 3 measurements + Land Extent */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                      gap: '16px',
                    }}
                  >
                    {showTab5Actual && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <label style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-secondary, #94a3b8)' }}>
                          As per Actual *
                        </label>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                          <input
                            type="text"
                            placeholder="Enter"
                            className={styles.inputField}
                            style={{ width: '100%', paddingRight: '36px' }}
                            value={dirData.actual ?? ''}
                            onChange={(e) => updateMeasurement(cardIdx, key, 'actual', e.target.value)}
                          />
                          <span
                            style={{
                              position: 'absolute',
                              right: '12px',
                              fontSize: '0.85rem',
                              color: 'var(--text-muted, #64748b)',
                              pointerEvents: 'none',
                              fontWeight: 500,
                            }}
                          >
                            ft
                          </span>
                        </div>
                      </div>
                    )}

                    {showTab5Docs && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <label style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-secondary, #94a3b8)' }}>
                          As per Document Provided
                        </label>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                          <input
                            type="text"
                            placeholder="Enter"
                            className={styles.inputField}
                            style={{ width: '100%', paddingRight: '36px' }}
                            value={dirData.document ?? ''}
                            onChange={(e) => updateMeasurement(cardIdx, key, 'document', e.target.value)}
                          />
                          <span
                            style={{
                              position: 'absolute',
                              right: '12px',
                              fontSize: '0.85rem',
                              color: 'var(--text-muted, #64748b)',
                              pointerEvents: 'none',
                              fontWeight: 500,
                            }}
                          >
                            ft
                          </span>
                        </div>
                      </div>
                    )}

                    {showTab5Plan && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <label style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-secondary, #94a3b8)' }}>
                          As per Plan
                        </label>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                          <input
                            type="text"
                            placeholder="Enter"
                            className={styles.inputField}
                            style={{ width: '100%', paddingRight: '36px' }}
                            value={dirData.plan ?? ''}
                            onChange={(e) => updateMeasurement(cardIdx, key, 'plan', e.target.value)}
                          />
                          <span
                            style={{
                              position: 'absolute',
                              right: '12px',
                              fontSize: '0.85rem',
                              color: 'var(--text-muted, #64748b)',
                              pointerEvents: 'none',
                              fontWeight: 500,
                            }}
                          >
                            ft
                          </span>
                        </div>
                      </div>
                    )}

                  </div>
                </div>
              );
            })}

            {/* ── Land Extent / Building Area (repeats inside each card) ── */}
            <div
              style={{
                marginTop: '24px',
                paddingTop: '20px',
                borderTop: '2px solid rgba(184, 134, 11, 0.15)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
                <span style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--primary-gold, #B8860B)', fontFamily: 'var(--font-heading)' }}>
                  {extentTitle}
                </span>
                <span style={{ fontSize: '0.72rem', fontWeight: 600, padding: '2px 8px', borderRadius: '9999px', background: 'rgba(184,134,11,0.08)', color: 'var(--primary-gold, #B8860B)', border: '1px solid rgba(184,134,11,0.2)' }}>
                  sqft
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
                {[
                  { label: 'As per Actual',    fk: isBuilding ? 'building_area_actual' : 'land_extent_actual', visible: showTab5Actual },
                  { label: 'As per Documents', fk: isBuilding ? 'building_area_documents' : 'land_extent_documents', visible: showTab5Docs },
                  { label: 'As per Plan',      fk: isBuilding ? 'building_area_plan' : 'land_extent_plan', visible: showTab5Plan },
                ].filter((item) => item.visible).map(({ label, fk }) => (
                  <div key={fk} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-secondary, #64748b)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {label}
                      <span style={{ fontSize: '0.72rem', padding: '1px 6px', borderRadius: '8px', background: 'rgba(184,134,11,0.1)', color: 'var(--primary-gold, #B8860B)', border: '1px solid rgba(184,134,11,0.2)', fontWeight: 600 }}>Auto / Manual</span>
                    </label>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <input
                        type="text"
                        placeholder="Auto or enter manually"
                        className={styles.inputField}
                        style={{ width: '100%', paddingRight: '44px', borderColor: 'rgba(184,134,11,0.3)', background: 'rgba(184,134,11,0.04)' }}
                        value={card[fk] ?? (isBuilding ? card[fk.replace('building_area_', 'land_extent_')] : '') ?? ''}
                        onChange={(e) => updateCardField(cardIdx, fk, e.target.value)}
                      />
                      <span style={{ position: 'absolute', right: '12px', fontSize: '0.78rem', color: 'var(--primary-gold, #B8860B)', pointerEvents: 'none', fontWeight: 600 }}>
                        sqft
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Description Box */}
            {showDescriptionBox && (
              <div
                style={{
                  marginTop: '22px',
                  paddingTop: '18px',
                  borderTop: '1px solid var(--border-color, rgba(255, 255, 255, 0.08))',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <label
                      style={{
                        fontSize: '0.95rem',
                        fontWeight: 600,
                        fontFamily: 'var(--font-heading)',
                        color: 'var(--text-primary)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <span>Description</span>
                    </label>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      Manual Entry
                    </span>
                  </div>
                  <textarea
                    rows={2}
                    placeholder="Enter description..."
                    value={card.measurement_description ?? ''}
                    onChange={(e) => updateCardField(cardIdx, 'measurement_description', e.target.value)}
                    className={styles.textarea}
                    style={{
                      width: '100%',
                      minHeight: '60px',
                      padding: '10px 14px',
                      fontSize: '0.9rem',
                      fontFamily: 'var(--font-body)',
                      resize: 'vertical',
                    }}
                  />
                </div>
              </div>
            )}

            {/* Note Box for Apartment Case Reflection */}
            {showNoteBox && (
              <div
                style={{
                  marginTop: '22px',
                  paddingTop: '18px',
                  borderTop: showDescriptionBox ? '1px dashed var(--border-color, rgba(255, 255, 255, 0.08))' : '1px solid var(--border-color, #e2e8f0)',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <label
                      style={{
                        fontSize: '0.95rem',
                        fontWeight: 600,
                        fontFamily: 'var(--font-heading)',
                        color: 'var(--text-primary)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <span>{noteLabel}</span>
                    </label>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      Manual Entry
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    placeholder="Enter manual data / note for apartment case (just reflection)..."
                    value={card.apartment_case_note ?? formData.technicalDetails?.apartment_case_note ?? ''}
                    onChange={(e) => updateApartmentNote(cardIdx, e.target.value)}
                    className={styles.textarea}
                    style={{
                      width: '100%',
                      minHeight: '75px',
                      padding: '10px 14px',
                      fontSize: '0.9rem',
                      fontFamily: 'var(--font-body)',
                      resize: 'vertical',
                    }}
                  />
                </div>
              </div>
            )}

            {/* ── Building Specifications (merged) ── */}
            {showBuildingSpecs && (
              <div
                style={{
                  marginTop: '28px',
                  paddingTop: '24px',
                  borderTop: '2px solid rgba(184, 134, 11, 0.18)',
                }}
              >
                {/* Sub-header */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    marginBottom: '20px',
                    flexWrap: 'wrap',
                  }}
                >
                  <h3
                    style={{
                      fontSize: '1.05rem',
                      fontWeight: 700,
                      color: 'var(--primary-gold, #B8860B)',
                      fontFamily: 'var(--font-heading)',
                      margin: 0,
                    }}
                  >
                    Building Specifications
                  </h3>
                  <span
                    style={{
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      padding: '3px 10px',
                      borderRadius: '12px',
                      background: 'rgba(201, 168, 76, 0.15)',
                      color: 'var(--primary-gold, #B8860B)',
                      border: '1px solid rgba(201, 168, 76, 0.35)',
                    }}
                  >
                    Floor #{cardIdx + 1}
                  </span>

                  {/* Description + Document Number inline (reflected from card) */}
                  <div style={{ display: 'flex', gap: '10px', flex: '1 1 300px', minWidth: '240px' }}>
                    <input
                      type="text"
                      placeholder="Description"
                      className={styles.inputField}
                      value={card.spec_description ?? ''}
                      onChange={(e) => updateCardField(cardIdx, 'spec_description', e.target.value)}
                      style={{ flex: 1, padding: '7px 12px', fontSize: '0.875rem' }}
                      title="Specification Description"
                    />
                    <input
                      type="text"
                      placeholder="Document Number"
                      className={styles.inputField}
                      value={card.spec_document_number ?? card.document_name ?? ''}
                      onChange={(e) => {
                        updateCardField(cardIdx, 'spec_document_number', e.target.value);
                        updateDocumentName(cardIdx, e.target.value);
                      }}
                      style={{ flex: 1, padding: '7px 12px', fontSize: '0.875rem' }}
                      title="Reflected from Document above"
                    />
                  </div>
                </div>

                {/* Area Fields 2-col grid */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                    gap: '16px',
                  }}
                >
                  {[
                    [{ label: 'Carpet Area', key: 'carpet_area' }, { label: 'Plinth Area', key: 'plinth_area' }],
                    [{ label: 'Built-Up Area', key: 'built_up_area' }, { label: 'Super-Built-Up Area', key: 'super_built_up_area' }],
                    [{ label: 'Slab Area', key: 'slab_area' }, null],
                    [{ label: 'Property Age (years)', key: 'property_age' }, { label: 'Residual Age (years)', key: 'residual_age' }],
                  ].map(([left, right]) => (
                    <React.Fragment key={left.key}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <label style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-secondary, #94a3b8)' }}>
                          {left.label}
                        </label>
                        <input
                          type="text"
                          placeholder="Enter"
                          className={styles.inputField}
                          value={card[left.key] ?? ''}
                          onChange={(e) => updateCardField(cardIdx, left.key, e.target.value)}
                        />
                      </div>
                      {right ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <label style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-secondary, #94a3b8)' }}>
                            {right.label}
                          </label>
                          <input
                            type="text"
                            placeholder="Enter"
                            className={styles.inputField}
                            value={card[right.key] ?? ''}
                            onChange={(e) => updateCardField(cardIdx, right.key, e.target.value)}
                          />
                        </div>
                      ) : (
                        <div />
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}

      {/* ── Final / Total Land Extent / Building Area — appears once after all cards ── */}
      <div
        style={{
          marginTop: '8px',
          padding: '20px 24px 24px',
          borderTop: '3px solid rgba(184, 134, 11, 0.3)',
          background: 'rgba(184,134,11,0.025)',
          borderRadius: '0 0 12px 12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
          <span style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--primary-gold, #B8860B)', fontFamily: 'var(--font-heading)' }}>
            {finalExtentTitle}
          </span>
          <span style={{ fontSize: '0.72rem', fontWeight: 600, padding: '2px 8px', borderRadius: '9999px', background: 'rgba(184,134,11,0.12)', color: 'var(--primary-gold, #B8860B)', border: '1px solid rgba(184,134,11,0.25)' }}>
            Auto / Manual
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
          {[
            { label: 'As per Actual',    srcKey: isBuilding ? 'building_area_actual'    : 'land_extent_actual', visible: showTab5Actual },
            { label: 'As per Documents', srcKey: isBuilding ? 'building_area_documents' : 'land_extent_documents', visible: showTab5Docs },
            { label: 'As per Plan',      srcKey: isBuilding ? 'building_area_plan'      : 'land_extent_plan', visible: showTab5Plan },
          ].filter((item) => item.visible).map(({ label, srcKey }) => {
            const total = cards.reduce((sum, c) => {
              const v = parseFloat(c[srcKey] || '') || 0;
              return sum + v;
            }, 0);
            const autoDisplayVal = total > 0 ? total.toFixed(2) : '';
            const overrideKey = `total_${srcKey}`;
            const overrideVal = formData.technicalDetails?.[overrideKey];
            const displayVal = overrideVal !== undefined && overrideVal !== null ? overrideVal : autoDisplayVal;
            return (
              <div key={srcKey} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)', fontFamily: 'var(--font-heading)' }}>
                  {label}
                </label>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <input
                    type="text"
                    placeholder="Auto or enter manually"
                    className={styles.inputField}
                    style={{ width: '100%', paddingRight: '48px', borderColor: 'rgba(184,134,11,0.4)', fontWeight: 600, fontSize: '1rem', background: 'rgba(184,134,11,0.04)' }}
                    value={displayVal}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormData((prev) => ({
                        ...prev,
                        technicalDetails: {
                          ...prev.technicalDetails,
                          [overrideKey]: val,
                        },
                      }));
                    }}
                  />
                  <span style={{ position: 'absolute', right: '12px', fontSize: '0.78rem', color: 'var(--primary-gold, #B8860B)', pointerEvents: 'none', fontWeight: 700 }}>
                    sqft
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
};

const BoundaryTable = () => {
  const { formData, updateField, tabConfig } = useFormContext();
  const sched = formData.scheduleDetails || {};
  const directions = ['east', 'west', 'north', 'south'];

  const extraBoundaries = sched.extra_boundaries || { docs: [], actual: [], plan: [] };

  const addExtraRow = (key) => {
    const currentList = Array.isArray(extraBoundaries[key]) ? extraBoundaries[key] : [];
    const updatedList = [...currentList, { title: '', values: ['', '', '', ''] }];
    updateField('scheduleDetails', 'extra_boundaries', { ...extraBoundaries, [key]: updatedList });
  };

  const removeExtraRow = (key, rowIdx) => {
    const currentList = Array.isArray(extraBoundaries[key]) ? extraBoundaries[key] : [];
    const updatedList = currentList.filter((_, i) => i !== rowIdx);
    updateField('scheduleDetails', 'extra_boundaries', { ...extraBoundaries, [key]: updatedList });
  };

  const updateExtraTitle = (key, rowIdx, val) => {
    const currentList = Array.isArray(extraBoundaries[key]) ? extraBoundaries[key] : [];
    const updatedList = currentList.map((row, ri) => {
      if (ri !== rowIdx) return row;
      if (typeof row === 'object' && !Array.isArray(row)) {
        return { ...row, title: val };
      }
      return { title: val, values: Array.isArray(row) ? row : ['', '', '', ''] };
    });
    updateField('scheduleDetails', 'extra_boundaries', { ...extraBoundaries, [key]: updatedList });
  };

  const updateExtraCell = (key, rowIdx, colIdx, val) => {
    const currentList = Array.isArray(extraBoundaries[key]) ? extraBoundaries[key] : [];
    const updatedList = currentList.map((row, ri) => {
      if (ri !== rowIdx) return row;
      const currentValues = Array.isArray(row)
        ? [...row]
        : (Array.isArray(row?.values) ? [...row.values] : ['', '', '', '']);
      currentValues[colIdx] = val;
      if (typeof row === 'object' && !Array.isArray(row)) {
        return { ...row, values: currentValues };
      }
      return { title: '', values: currentValues };
    });
    updateField('scheduleDetails', 'extra_boundaries', { ...extraBoundaries, [key]: updatedList });
  };

  const getRowTitle = (r) => (r && typeof r === 'object' && !Array.isArray(r) ? r.title || '' : '');
  const getRowValue = (r, ci) => {
    if (Array.isArray(r)) return r[ci] || '';
    if (r && Array.isArray(r.values)) return r.values[ci] || '';
    return '';
  };

  const staticRows = [
    { label: 'As per Documents', prefix: 'docs', extraKey: 'docs', titlePlaceholder: 'Enter Document Title / No.' },
    { label: 'As Per Actual Visit', prefix: 'actual', extraKey: 'actual', titlePlaceholder: 'Enter Visit Description' },
    { label: 'As Per Plan', prefix: 'plan', extraKey: 'plan', titlePlaceholder: 'Enter Plan Description' },
    { label: 'Boundary Matching Status', prefix: 'status', extraKey: null },
    { label: 'Property Identification Status', prefix: 'identification', single: true, extraKey: null },
  ];

  const labelCellStyle = {
    fontSize: '0.9rem',
    fontWeight: '600',
    color: 'var(--text-primary)',
    whiteSpace: 'nowrap',
    paddingRight: '8px',
  };

  const plusBtnStyle = {
    background: 'rgba(201,168,76,0.1)',
    border: '1.5px solid #C9A84C',
    color: '#C9A84C',
    borderRadius: '50%',
    width: '22px',
    height: '22px',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    fontSize: '1rem',
    fontWeight: '700',
    lineHeight: 1,
    marginLeft: '6px',
    flexShrink: 0,
  };

  const minusBtnStyle = {
    background: 'rgba(239,68,68,0.09)',
    border: '1.5px solid rgba(239,68,68,0.4)',
    color: '#ef4444',
    borderRadius: '50%',
    width: '20px',
    height: '20px',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    fontSize: '1rem',
    fontWeight: '700',
    lineHeight: 1,
    marginLeft: '4px',
    flexShrink: 0,
  };

  return (
    <div style={{ marginBottom: '40px', overflowX: 'auto', padding: '0 10px' }}>
      <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '10px 15px' }}>
        <thead>
          <tr>
            <th style={{ textAlign: 'left', width: '24%', fontWeight: '600', fontSize: '0.9rem', color: 'var(--text-primary)' }}>
              Source / Description
            </th>
            {directions.map((dir) => (
              <th key={dir} style={{ textAlign: 'left', fontWeight: '600', fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                {dir.charAt(0).toUpperCase() + dir.slice(1)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {staticRows.filter((row) => {
            if (row.prefix === 'actual') return tabConfig?.tab3?.actual !== false;
            if (row.prefix === 'docs') return tabConfig?.tab3?.docs !== false;
            if (row.prefix === 'plan') return tabConfig?.tab3?.plan !== false;
            return true;
          }).map((row) => {
            const extra = row.extraKey && Array.isArray(extraBoundaries[row.extraKey]) ? extraBoundaries[row.extraKey] : [];
            return (
              <React.Fragment key={row.label}>
                {/* Main row */}
                <tr>
                  <td style={{ ...labelCellStyle, verticalAlign: 'bottom' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span>{row.label}</span>
                        {row.extraKey && (
                          <button
                            type="button"
                            style={plusBtnStyle}
                            title={`Add another ${row.label} row`}
                            onClick={() => addExtraRow(row.extraKey)}
                          >+</button>
                        )}
                      </div>
                      {row.extraKey && (
                        <input
                          type="text"
                          className={styles.inputField}
                          style={{ padding: '8px 10px', fontSize: '0.85rem', width: '100%' }}
                          placeholder={row.titlePlaceholder || 'Enter description / title'}
                          value={sched[`${row.prefix}_title`] || ''}
                          onChange={(e) => updateField('scheduleDetails', `${row.prefix}_title`, e.target.value)}
                        />
                      )}
                    </div>
                  </td>
                  {row.single ? (
                    <td colSpan={4} style={{ verticalAlign: 'bottom' }}>
                      <input
                        type="text"
                        className={styles.inputField}
                        style={{ padding: '10px', fontSize: '0.9rem', width: '100%' }}
                        value={sched.property_identification_status || ''}
                        onChange={(e) => updateField('scheduleDetails', 'property_identification_status', e.target.value)}
                      />
                    </td>
                  ) : (
                    directions.map((dir) => {
                      const fieldName = `${dir}_boundary_${row.prefix}`;
                      return (
                        <td key={fieldName} style={{ verticalAlign: 'bottom' }}>
                          <input
                            type="text"
                            className={styles.inputField}
                            style={{ padding: '10px', fontSize: '0.9rem', width: '100%' }}
                            value={sched[fieldName] ?? ''}
                            onChange={(e) => updateField('scheduleDetails', fieldName, e.target.value)}
                          />
                        </td>
                      );
                    })
                  )}
                </tr>

                {/* Extra rows */}
                {extra.map((extraRow, ri) => (
                  <tr key={`${row.extraKey}-extra-${ri}`}>
                    <td style={{ ...labelCellStyle, verticalAlign: 'bottom' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span style={{ fontSize: '0.82rem', fontWeight: '600', color: 'var(--text-muted)' }}>
                            {row.label} {ri + 2}
                          </span>
                          <button
                            type="button"
                            style={minusBtnStyle}
                            title="Remove row"
                            onClick={() => removeExtraRow(row.extraKey, ri)}
                          >−</button>
                        </div>
                        <input
                          type="text"
                          className={styles.inputField}
                          style={{ padding: '8px 10px', fontSize: '0.85rem', width: '100%' }}
                          placeholder={row.titlePlaceholder || 'Enter description / title'}
                          value={getRowTitle(extraRow)}
                          onChange={(e) => updateExtraTitle(row.extraKey, ri, e.target.value)}
                        />
                      </div>
                    </td>
                    {directions.map((dir, ci) => (
                      <td key={`${row.extraKey}-${ri}-${ci}`} style={{ verticalAlign: 'bottom' }}>
                        <input
                          type="text"
                          className={styles.inputField}
                          style={{ padding: '10px', fontSize: '0.9rem', width: '100%' }}
                          value={getRowValue(extraRow, ci)}
                          onChange={(e) => updateExtraCell(row.extraKey, ri, ci, e.target.value)}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

const LandExtentTable = ({ isGuideline = false, showSelectionOption = true }) => {
  const { formData, setFormData, tabConfig } = useFormContext();
  const isBasisVisible = (basis) => {
    if (basis === 'as_per_actual') return tabConfig?.tab6?.actual !== false;
    if (basis === 'as_per_documents') return tabConfig?.tab6?.docs !== false;
    if (basis === 'as_per_plan') return tabConfig?.tab6?.plan !== false;
    return true;
  };

  const stateKey = isGuideline ? 'guidelineLandExtentValuations' : 'landExtentValuations';
  const basisKeyField = isGuideline ? 'guideline_land_valuation_basis' : 'land_valuation_basis';
  const cardChoiceKey = isGuideline ? 'selected_guideline_land_card' : 'selected_land_card';
  const perCardStoreKey = isGuideline ? 'perCardGuidelineLandExtentValuations' : 'perCardLandExtentValuations';
  const radioPrefix = isGuideline ? 'guideline_land_val' : 'market_land_val';

  const labels = [
    'As Per Documents (Sq Ft)',
    'As Per Actual (Sq Ft)',
    'As Per Plan (Sq Ft)',
    'Final Selected (Sq Ft)',
  ];

  const ORDERED_BASIS = ['as_per_documents', 'as_per_actual', 'as_per_plan', 'final_selected'];

  const basisLabels = {
    as_per_documents: 'As Per Documents',
    as_per_actual: 'As Per Actual',
    as_per_plan: 'As Per Plan',
  };

  const currentBasis = formData[basisKeyField] || 'as_per_documents';

  const resolveLandCards = (tech) => {
    const raw = tech?.landMeasurements;
    return Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? [raw] : []);
  };

  const landCards = resolveLandCards(formData.technicalDetails);
  const activeCardChoice = formData[cardChoiceKey] || (landCards.length > 1 ? 'all' : '0');

  const calculateCardArea = (card, field) => {
    if (!card) return 0;
    const parseDim = (v) => {
      if (!v) return 0;
      const num = parseFloat(String(v).replace(/,/g, '').trim());
      return isNaN(num) || num < 0 ? 0 : num;
    };

    const n = parseDim(card.north?.[field]);
    const s = parseDim(card.south?.[field]);
    const e = parseDim(card.east?.[field]);
    const w = parseDim(card.west?.[field]);

    if (!n && !s && !e && !w) return 0;

    const length = n > 0 && s > 0 ? (n + s) / 2 : (n || s || 0);
    const width = e > 0 && w > 0 ? (e + w) / 2 : (e || w || 0);

    if (length > 0 && width > 0) {
      return Math.round(length * width);
    }
    return 0;
  };

  const getExtentForCard = (card, basisKey) => {
    if (!card) return '';
    const measureField = basisKey === 'as_per_actual' ? 'actual' : basisKey === 'as_per_documents' ? 'document' : 'plan';
    const extentField = basisKey === 'as_per_actual' ? 'land_extent_actual' : basisKey === 'as_per_documents' ? 'land_extent_documents' : 'land_extent_plan';

    const explicit = card[extentField];
    if (explicit !== undefined && explicit !== null && String(explicit).trim() !== '') {
      return String(explicit).trim();
    }

    const computed = calculateCardArea(card, measureField);
    return computed > 0 ? String(computed) : '';
  };

  const getCumulativeExtentForBasis = (basisKey, cards) => {
    if (!cards || cards.length === 0) return '';
    const bottomKey = basisKey === 'as_per_actual' ? 'final_extent_actual' : basisKey === 'as_per_documents' ? 'final_extent_documents' : 'final_extent_plan';
    const bottomVal = cards[0]?.[bottomKey];
    if (bottomVal !== undefined && bottomVal !== null && String(bottomVal).trim() !== '') {
      return String(bottomVal).trim();
    }

    let sum = 0;
    let hasAny = false;
    cards.forEach((c) => {
      const valStr = getExtentForCard(c, basisKey);
      const val = parseFloat(String(valStr).replace(/,/g, ''));
      if (!isNaN(val) && val > 0) {
        sum += val;
        hasAny = true;
      }
    });
    return hasAny ? String(Math.round(sum)) : '';
  };

  const getLandExtentForChoice = (basisKey, tech, cardChoice, currentValuationBasis) => {
    const cards = resolveLandCards(tech);
    const activeBasis = currentValuationBasis || 'as_per_documents';
    const choice = cardChoice !== undefined ? cardChoice : (cards.length > 1 ? 'all' : '0');

    if (choice === 'all') {
      if (basisKey === 'final_selected') {
        const bottomFinal = cards[0]?.final_land_extent || '';
        if (bottomFinal) return bottomFinal;
        return getCumulativeExtentForBasis(activeBasis, cards);
      }
      return getCumulativeExtentForBasis(basisKey, cards);
    }

    const cardIdx = parseInt(choice, 10);
    if (!isNaN(cardIdx) && cards[cardIdx]) {
      const card = cards[cardIdx];
      if (basisKey === 'final_selected') {
        return card.final_land_extent || getExtentForCard(card, activeBasis);
      }
      return getExtentForCard(card, basisKey);
    }

    if (cards.length === 1) {
      if (basisKey === 'final_selected') {
        return cards[0].final_land_extent || getExtentForCard(cards[0], activeBasis);
      }
      return getExtentForCard(cards[0], basisKey);
    }

    return '';
  };

  const emptyRows = () => ORDERED_BASIS.map(b => ({
    basis_of_valuation: b,
    land_extent_sqft: '',
    cost_per_sqft: '',
    total_value: '',
  }));

  const normalizeRows = (rows) => {
    const list = Array.isArray(rows) ? rows : [];
    return ORDERED_BASIS.map(b => {
      const found = list.find(r => r.basis_of_valuation === b);
      return found ? { ...found } : { basis_of_valuation: b, land_extent_sqft: '', cost_per_sqft: '', total_value: '' };
    });
  };

  const getPerCardStore = (prev) => prev[perCardStoreKey] || {};

  const getCardRows = (prev, choice) => {
    const store = getPerCardStore(prev);
    return store[choice] ? normalizeRows(store[choice]) : emptyRows();
  };

  const applyLandBasisFill = (prev, basis, cardChoice) => {
    const cards = resolveLandCards(prev.technicalDetails);
    const choice = cardChoice !== undefined ? cardChoice : (prev[cardChoiceKey] || (cards.length > 1 ? 'all' : '0'));
    const store = getPerCardStore(prev);

    if (choice === 'all') {
      const existingAllRows = getCardRows(prev, 'all');
      const updated = ORDERED_BASIS.map((b) => {
        const extentVal = getLandExtentForChoice(b, prev.technicalDetails, 'all', basis);
        const extentNum = parseFloat(String(extentVal || '').replace(/,/g, '')) || 0;

        let sumTotal = 0;
        let hasCardTotals = false;
        cards.forEach((_, cIdx) => {
          const cRows = store[String(cIdx)] || [];
          const cRow = cRows.find(r => r.basis_of_valuation === b);
          const val = parseFloat(String(cRow?.total_value || '').replace(/,/g, ''));
          if (!isNaN(val) && val > 0) {
            sumTotal += val;
            hasCardTotals = true;
          }
        });

        const existingRow = existingAllRows.find(r => r.basis_of_valuation === b) || {};
        if (hasCardTotals) {
          const effectiveCost = extentNum > 0 ? String(Math.round(sumTotal / extentNum)) : (existingRow.cost_per_sqft || '');
          return {
            basis_of_valuation: b,
            land_extent_sqft: extentVal,
            cost_per_sqft: effectiveCost,
            total_value: String(Math.round(sumTotal)),
          };
        } else {
          const costNum = parseFloat(String(existingRow.cost_per_sqft || '').replace(/,/g, '')) || 0;
          const totalVal = extentNum > 0 && costNum > 0 ? String(Math.round(extentNum * costNum)) : (existingRow.total_value || '');
          return {
            basis_of_valuation: b,
            land_extent_sqft: extentVal,
            cost_per_sqft: existingRow.cost_per_sqft || '',
            total_value: totalVal,
          };
        }
      });

      const newStore = { ...store, all: updated };
      return {
        ...prev,
        [stateKey]: updated,
        [cardChoiceKey]: 'all',
        [basisKeyField]: basis,
        [perCardStoreKey]: newStore,
      };
    } else {
      const existingRows = getCardRows(prev, choice);
      const updated = ORDERED_BASIS.map((b) => {
        const extentVal = getLandExtentForChoice(b, prev.technicalDetails, choice, basis);
        const existingRow = existingRows.find(r => r.basis_of_valuation === b) || {};
        const costNum = parseFloat(String(existingRow.cost_per_sqft || '').replace(/,/g, '')) || 0;
        const extentNum = parseFloat(String(extentVal || '').replace(/,/g, '')) || 0;
        const totalVal = extentNum > 0 && costNum > 0 ? String(Math.round(extentNum * costNum)) : (existingRow.total_value || '');

        return {
          basis_of_valuation: b,
          land_extent_sqft: extentVal,
          cost_per_sqft: existingRow.cost_per_sqft || '',
          total_value: totalVal,
        };
      });

      const tempStore = { ...store, [choice]: updated };
      const cumulativeAllRows = ORDERED_BASIS.map((b) => {
        const extentVal = getLandExtentForChoice(b, prev.technicalDetails, 'all', basis);
        const extentNum = parseFloat(String(extentVal || '').replace(/,/g, '')) || 0;

        let sumTotal = 0;
        let hasCardTotals = false;
        cards.forEach((_, cIdx) => {
          const cRows = tempStore[String(cIdx)] || [];
          const cRow = cRows.find(r => r.basis_of_valuation === b);
          const val = parseFloat(String(cRow?.total_value || '').replace(/,/g, ''));
          if (!isNaN(val) && val > 0) {
            sumTotal += val;
            hasCardTotals = true;
          }
        });

        const existingAllRow = (tempStore['all'] || []).find(r => r.basis_of_valuation === b) || {};
        if (hasCardTotals) {
          const effectiveCost = extentNum > 0 ? String(Math.round(sumTotal / extentNum)) : (existingAllRow.cost_per_sqft || '');
          return {
            basis_of_valuation: b,
            land_extent_sqft: extentVal,
            cost_per_sqft: effectiveCost,
            total_value: String(Math.round(sumTotal)),
          };
        } else {
          const costNum = parseFloat(String(existingAllRow.cost_per_sqft || '').replace(/,/g, '')) || 0;
          const totalVal = extentNum > 0 && costNum > 0 ? String(Math.round(extentNum * costNum)) : (existingAllRow.total_value || '');
          return {
            basis_of_valuation: b,
            land_extent_sqft: extentVal,
            cost_per_sqft: existingAllRow.cost_per_sqft || '',
            total_value: totalVal,
          };
        }
      });

      const newStore = { ...tempStore, all: cumulativeAllRows };
      return {
        ...prev,
        [stateKey]: updated,
        [cardChoiceKey]: choice,
        [basisKeyField]: basis,
        [perCardStoreKey]: newStore,
      };
    }
  };

  // Ensure all 4 rows exist on mount
  useEffect(() => {
    setFormData((prev) => {
      const currentCards = resolveLandCards(prev.technicalDetails);
      const currentChoice = prev[cardChoiceKey] || (currentCards.length > 1 ? 'all' : '0');
      const basis = prev[basisKeyField] || 'as_per_documents';
      return applyLandBasisFill(prev, basis, currentChoice);
    });
  }, [landCards.length]);

  // Reflect selection into final_selected row immediately
  const handleSelectBasis = (basisKey) => {
    setFormData((prev) => {
      const currentChoice = prev[cardChoiceKey] || (landCards.length > 1 ? 'all' : '0');
      const list = [...(prev[stateKey] || [])];
      const sourceRow = list.find((r) => r.basis_of_valuation === basisKey);
      const finalIndex = list.findIndex((r) => r.basis_of_valuation === 'final_selected');

      if (sourceRow && finalIndex !== -1) {
        const finalRow = { ...list[finalIndex] };
        finalRow.land_extent_sqft = sourceRow.land_extent_sqft || '';

        if (sourceRow.cost_per_sqft) {
          finalRow.cost_per_sqft = sourceRow.cost_per_sqft;
        }

        const extentNum = parseFloat(String(finalRow.land_extent_sqft || '').replace(/,/g, '')) || 0;
        const costNum = parseFloat(String(finalRow.cost_per_sqft || '').replace(/,/g, '')) || 0;
        if (extentNum > 0 && costNum > 0) {
          finalRow.total_value = String(Math.round(extentNum * costNum));
        } else if (sourceRow.total_value) {
          finalRow.total_value = sourceRow.total_value;
        } else {
          finalRow.total_value = '';
        }

        list[finalIndex] = finalRow;
      }

      const store = getPerCardStore(prev);
      const newStore = { ...store, [currentChoice]: list };

      return {
        ...prev,
        [basisKeyField]: basisKey,
        [stateKey]: list,
        [perCardStoreKey]: newStore,
      };
    });
  };

  // handleCardSelect: save current card rows, switch to target card, load its values
  const handleCardSelect = (targetChoice) => {
    setFormData((prev) => {
      const currentChoice = prev[cardChoiceKey] || (landCards.length > 1 ? 'all' : '0');
      const store = getPerCardStore(prev);
      const savedStore = { ...store, [currentChoice]: normalizeRows(prev[stateKey]) };
      const prevWithSaved = {
        ...prev,
        [perCardStoreKey]: savedStore,
        [cardChoiceKey]: targetChoice,
      };
      const basis = prev[basisKeyField] || 'as_per_documents';
      return applyLandBasisFill(prevWithSaved, basis, targetChoice);
    });
  };

  // Automatically update when measurements or extents change in Technical tab
  useEffect(() => {
    setFormData((prev) => {
      const currentCards = resolveLandCards(prev.technicalDetails);
      const currentChoice = prev[cardChoiceKey] || (currentCards.length > 1 ? 'all' : '0');
      const basis = prev[basisKeyField] || 'as_per_documents';
      return applyLandBasisFill(prev, basis, currentChoice);
    });
  }, [
    JSON.stringify(
      (Array.isArray(formData.technicalDetails?.landMeasurements)
        ? formData.technicalDetails.landMeasurements
        : Object.values(formData.technicalDetails?.landMeasurements || {})
      ).map(c => ({
        doc: c.document_name,
        desc: c.description,
        ext_act: c.land_extent_actual,
        ext_doc: c.land_extent_documents,
        ext_plan: c.land_extent_plan,
        n: c.north, s: c.south, e: c.east, w: c.west,
        f_act: c.final_extent_actual,
        f_doc: c.final_extent_documents,
        f_plan: c.final_extent_plan,
        f_land: c.final_land_extent,
      }))
    ),
  ]);

  const syncFromLandMeasurements = () => {
    const basis = formData[basisKeyField] || 'as_per_documents';
    const choice = formData[cardChoiceKey] || (landCards.length > 1 ? 'all' : '0');
    setFormData((prev) => applyLandBasisFill(prev, basis, choice));
  };

  const handleLandChange = (idx, field, value) => {
    setFormData((prev) => {
      const currentChoice = prev[cardChoiceKey] || (landCards.length > 1 ? 'all' : '0');
      const list = [...(prev[stateKey] || [])];
      const cur = { ...(list[idx] || {}) };
      cur[field] = value;

      if (field === 'land_extent_sqft' || field === 'cost_per_sqft') {
        const extent = parseFloat(String(cur.land_extent_sqft || '').replace(/,/g, '')) || 0;
        const cost = parseFloat(String(cur.cost_per_sqft || '').replace(/,/g, '')) || 0;
        if (extent > 0 && cost > 0) {
          cur.total_value = String(Math.round(extent * cost));
        } else if (!cur.land_extent_sqft || !cur.cost_per_sqft) {
          if (field === 'land_extent_sqft' && !value) cur.total_value = '';
          if (field === 'cost_per_sqft' && !value) cur.total_value = '';
        }
      }

      list[idx] = cur;

      // If this row is the currently selected basis, mirror it into Final Selected!
      const activeBasis = prev[basisKeyField] || 'as_per_documents';
      if (cur.basis_of_valuation === activeBasis) {
        const finalIndex = list.findIndex((r) => r.basis_of_valuation === 'final_selected');
        if (finalIndex !== -1 && finalIndex !== idx) {
          const finalRow = { ...list[finalIndex] };
          if (field === 'land_extent_sqft') {
            finalRow.land_extent_sqft = value;
          } else if (field === 'cost_per_sqft') {
            finalRow.cost_per_sqft = value;
          } else if (field === 'total_value') {
            finalRow.total_value = value;
          }

          const fExtent = parseFloat(String(finalRow.land_extent_sqft || '').replace(/,/g, '')) || 0;
          const fCost = parseFloat(String(finalRow.cost_per_sqft || '').replace(/,/g, '')) || 0;
          if (fExtent > 0 && fCost > 0) {
            finalRow.total_value = String(Math.round(fExtent * fCost));
          } else if (!finalRow.land_extent_sqft || !finalRow.cost_per_sqft) {
            if (field === 'land_extent_sqft' && !value) finalRow.total_value = '';
            if (field === 'cost_per_sqft' && !value) finalRow.total_value = '';
          }

          list[finalIndex] = finalRow;
        }
      }

      const store = getPerCardStore(prev);
      const newStore = { ...store, [currentChoice]: list };

      // Also refresh cumulative 'all' rows if currently modifying a specific document
      if (currentChoice !== 'all' && landCards.length > 1) {
        const cumulativeAll = ORDERED_BASIS.map((b) => {
          const extentVal = getLandExtentForChoice(b, prev.technicalDetails, 'all', activeBasis);
          const extentNum = parseFloat(String(extentVal || '').replace(/,/g, '')) || 0;

          let sumTotal = 0;
          let hasCardTotals = false;
          landCards.forEach((_, cIdx) => {
            const cRows = newStore[String(cIdx)] || [];
            const cRow = cRows.find(r => r.basis_of_valuation === b);
            const val = parseFloat(String(cRow?.total_value || '').replace(/,/g, ''));
            if (!isNaN(val) && val > 0) {
              sumTotal += val;
              hasCardTotals = true;
            }
          });

          const existingAllRow = (newStore['all'] || []).find(r => r.basis_of_valuation === b) || {};
          if (hasCardTotals) {
            const effectiveCost = extentNum > 0 ? String(Math.round(sumTotal / extentNum)) : (existingAllRow.cost_per_sqft || '');
            return {
              basis_of_valuation: b,
              land_extent_sqft: extentVal,
              cost_per_sqft: effectiveCost,
              total_value: String(Math.round(sumTotal)),
            };
          } else {
            const costNum = parseFloat(String(existingAllRow.cost_per_sqft || '').replace(/,/g, '')) || 0;
            const totalVal = extentNum > 0 && costNum > 0 ? String(Math.round(extentNum * costNum)) : (existingAllRow.total_value || '');
            return {
              basis_of_valuation: b,
              land_extent_sqft: extentVal,
              cost_per_sqft: existingAllRow.cost_per_sqft || '',
              total_value: totalVal,
            };
          }
        });
        newStore.all = cumulativeAll;
      }

      return {
        ...prev,
        [stateKey]: list,
        [perCardStoreKey]: newStore,
      };
    });
  };

  const selectedDocIndex = parseInt(activeCardChoice, 10);
  const selectedDocCard = !isNaN(selectedDocIndex) ? landCards[selectedDocIndex] : null;
  const selectedDocLabel = selectedDocCard
    ? (selectedDocCard.document_name || selectedDocCard.description || '')
    : '';

  const activeRows = formData[stateKey] || [];
  const currentCumulativeExtent = getCumulativeExtentForBasis(currentBasis, landCards);

  return (
    <div style={{ marginBottom: '15px' }}>
      {/* Top Status & Reflect button */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
        <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          {activeCardChoice === 'all'
            ? (landCards.length > 0
                ? `Reflecting cumulative values calculated from Land Measurements (${landCards.length} document${landCards.length > 1 ? 's' : ''})`
                : 'Enter Land Measurements in Technical tab to auto-reflect extents')
            : `Reflecting values for Document #${selectedDocIndex + 1}${selectedDocLabel ? ` (${selectedDocLabel})` : ''}`}
        </span>
        <button
          type="button"
          onClick={syncFromLandMeasurements}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '5px 12px',
            borderRadius: '4px',
            background: 'rgba(201, 168, 76, 0.12)',
            border: '1px solid rgba(201, 168, 76, 0.4)',
            color: 'var(--primary-gold, #C9A84C)',
            fontSize: '0.8rem',
            fontWeight: '600',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
        >
          ▶ Auto-fill from Land Measurements
        </button>
      </div>

      {/* Document Selection Pills (when more than 1 document is added in Technical tab) */}
      {landCards.length > 1 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            flexWrap: 'wrap',
            marginBottom: '16px',
            padding: '10px 16px',
            borderRadius: '8px',
            background: 'rgba(201, 168, 76, 0.08)',
            border: '1px solid rgba(201, 168, 76, 0.35)',
          }}
        >
          <span style={{ fontSize: '0.85rem', fontWeight: '700', color: 'var(--primary-gold, #C9A84C)' }}>
            Land Specification ({landCards.length} Documents Added):
          </span>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => handleCardSelect('all')}
              style={{
                padding: '5px 14px',
                borderRadius: '16px',
                fontSize: '0.8rem',
                fontWeight: '700',
                cursor: 'pointer',
                border: activeCardChoice === 'all' ? '1px solid #C9A84C' : '1px solid rgba(255,255,255,0.15)',
                background: activeCardChoice === 'all' ? 'var(--primary-gold, #C9A84C)' : 'rgba(255,255,255,0.06)',
                color: activeCardChoice === 'all' ? '#000000' : 'var(--text-secondary)',
                transition: 'all 0.2s ease',
              }}
            >
              ✦ All Documents (Cumulative: {currentCumulativeExtent || '—'} sqft)
            </button>
            {landCards.map((c, idx) => {
              const isActive = activeCardChoice === String(idx);
              const docIdentifier = c.document_name || c.description || '';
              const docExtent = getExtentForCard(c, currentBasis) || getExtentForCard(c, 'as_per_documents') || getExtentForCard(c, 'as_per_actual') || '';
              const label = `Document #${idx + 1}${docIdentifier ? `: ${docIdentifier}` : ''}${docExtent ? ` (${docExtent} sqft)` : ''}`;
              return (
                <button
                  key={c.id || idx}
                  type="button"
                  onClick={() => handleCardSelect(String(idx))}
                  style={{
                    padding: '5px 14px',
                    borderRadius: '16px',
                    fontSize: '0.8rem',
                    fontWeight: '600',
                    cursor: 'pointer',
                    border: isActive ? '1px solid #3b82f6' : '1px solid rgba(255,255,255,0.15)',
                    background: isActive ? '#2563eb' : 'rgba(255,255,255,0.06)',
                    color: isActive ? '#ffffff' : 'var(--text-secondary)',
                    transition: 'all 0.2s ease',
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: 'auto' }}>
            Click a document to load its values
          </span>
        </div>
      )}

      <div style={{ overflowX: 'auto', marginBottom: '10px' }}>
        <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '10px' }}>
          <thead>
            <tr>
              <th style={{ textAlign: 'left', color: 'var(--text-primary)', fontWeight: '600', paddingBottom: '10px', width: '38%' }}>Basis of Valuation</th>
              <th style={{ textAlign: 'left', color: 'var(--text-primary)', fontWeight: '600', paddingBottom: '10px', width: '20%' }}>Land Extent</th>
              <th style={{ textAlign: 'left', color: 'var(--text-primary)', fontWeight: '600', paddingBottom: '10px', width: '20%' }}>Cost Per Sqft</th>
              <th style={{ textAlign: 'left', color: 'var(--text-primary)', fontWeight: '600', paddingBottom: '10px', width: '22%' }}>Total Value</th>
            </tr>
          </thead>
          <tbody>
            {activeRows.map((row, idx) => {
              if (!isBasisVisible(row.basis_of_valuation)) return null;
              const isFinal = row.basis_of_valuation === 'final_selected';
              const isSelected = !isFinal && currentBasis === row.basis_of_valuation;

              const technicalFinalExtent = activeCardChoice === 'all'
                ? (resolveLandCards(formData.technicalDetails)[0]?.final_land_extent || '')
                : (resolveLandCards(formData.technicalDetails)[parseInt(activeCardChoice, 10)]?.final_land_extent || '');

              return (
                <tr
                  key={row.basis_of_valuation || idx}
                  style={{
                    background: isSelected
                      ? 'rgba(201, 168, 76, 0.08)'
                      : isFinal
                        ? 'rgba(59, 130, 246, 0.05)'
                        : 'transparent',
                    borderRadius: '6px',
                    transition: 'background 0.2s ease',
                  }}
                >
                  <td style={{ fontSize: '0.95rem', fontWeight: '600', color: 'var(--text-primary)', paddingRight: '15px' }}>
                    {!isFinal ? (
                      <label
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '10px',
                          cursor: 'pointer',
                          width: '100%',
                          userSelect: 'none',
                        }}
                      >
                        <input
                          type="radio"
                          name={`${radioPrefix}_table_select`}
                          checked={isSelected}
                          onChange={() => handleSelectBasis(row.basis_of_valuation)}
                          style={{
                            width: '18px',
                            height: '18px',
                            accentColor: '#C9A84C',
                            cursor: 'pointer',
                            flexShrink: 0,
                          }}
                        />
                        <span style={{ color: isSelected ? 'var(--primary-gold, #C9A84C)' : 'inherit', fontWeight: isSelected ? '700' : '600' }}>
                          {labels[idx] || row.basis_of_valuation}
                        </span>
                        {isSelected && (
                          <span
                            style={{
                              fontSize: '0.7rem',
                              padding: '2px 8px',
                              borderRadius: '12px',
                              background: 'rgba(201, 168, 76, 0.2)',
                              border: '1px solid rgba(201, 168, 76, 0.5)',
                              color: 'var(--primary-gold, #C9A84C)',
                              fontWeight: '700',
                              marginLeft: '4px',
                            }}
                          >
                            Selected
                          </span>
                        )}
                      </label>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '18px',
                            height: '18px',
                            borderRadius: '50%',
                            background: 'var(--primary-gold, #C9A84C)',
                            color: '#000',
                            fontSize: '11px',
                            fontWeight: 'bold',
                            flexShrink: 0,
                          }}
                        >
                          ✓
                        </span>
                        <span style={{ fontWeight: '700', color: 'var(--primary-gold, #C9A84C)' }}>
                          Final Selected (Sq Ft)
                        </span>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            padding: '2px 8px',
                            borderRadius: '12px',
                            background: 'rgba(59, 130, 246, 0.15)',
                            border: '1px solid rgba(59, 130, 246, 0.4)',
                            color: '#60a5fa',
                            fontWeight: '600',
                          }}
                        >
                          ✦ Reflected from {basisLabels[currentBasis] || 'Selected'}
                        </span>
                      </div>
                    )}
                  </td>
                  <td>
                    <input
                      type="text"
                      className={styles.inputField}
                      placeholder="Sq Ft"
                      value={row.land_extent_sqft || ''}
                      onChange={(e) => handleLandChange(idx, 'land_extent_sqft', e.target.value)}
                      title={isFinal && technicalFinalExtent ? 'Reflected from Final Land Extent in Technical tab (editable)' : undefined}
                      style={
                        isFinal
                          ? {
                              borderColor: 'rgba(201, 168, 76, 0.6)',
                              fontWeight: '600',
                              ...(technicalFinalExtent
                                ? {
                                    background: 'rgba(184,134,11,0.05)',
                                    color: 'var(--primary-gold, #B8860B)',
                                  }
                                : {}),
                            }
                          : undefined
                      }
                    />
                    {isFinal && technicalFinalExtent && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          marginTop: '4px',
                          fontSize: '0.68rem',
                          color: '#60a5fa',
                          fontWeight: 600,
                        }}
                      >
                        <span>↑</span>
                        <span>Reflected from Technical tab</span>
                      </div>
                    )}
                  </td>
                  <td>
                    <input
                      type="text"
                      className={styles.inputField}
                      placeholder="Cost"
                      value={row.cost_per_sqft || ''}
                      onChange={(e) => handleLandChange(idx, 'cost_per_sqft', e.target.value)}
                      style={
                        isFinal
                          ? { borderColor: 'rgba(201, 168, 76, 0.6)', fontWeight: '600' }
                          : undefined
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      className={styles.inputField}
                      placeholder="Total"
                      value={row.total_value || ''}
                      onChange={(e) => handleLandChange(idx, 'total_value', e.target.value)}
                      style={
                        isFinal
                          ? { borderColor: 'rgba(201, 168, 76, 0.6)', fontWeight: '700', color: 'var(--primary-gold, #C9A84C)' }
                          : undefined
                      }
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Interactive "Provide Selection Option For Final Valuation" component */}
      {showSelectionOption && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            marginTop: '10px',
            marginBottom: '15px',
            padding: '12px 18px',
            borderRadius: '8px',
            background: 'rgba(201, 168, 76, 0.08)',
            border: '1px solid rgba(201, 168, 76, 0.3)',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: '0.9rem', fontWeight: '700', color: 'var(--text-primary)' }}>
            Provide Selection Option For Final Valuation:
          </span>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            {[
              { id: 'as_per_documents', label: 'As Per Documents' },
              { id: 'as_per_actual', label: 'As Per Actual' },
              { id: 'as_per_plan', label: 'As Per Plan' },
            ].filter((opt) => isBasisVisible(opt.id)).map((opt) => {
              const active = currentBasis === opt.id;
              return (
                <label
                  key={opt.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    cursor: 'pointer',
                    padding: '6px 14px',
                    borderRadius: '20px',
                    fontSize: '0.85rem',
                    fontWeight: active ? '700' : '500',
                    border: active ? '1px solid #C9A84C' : '1px solid rgba(255, 255, 255, 0.15)',
                    background: active ? 'rgba(201, 168, 76, 0.22)' : 'rgba(255, 255, 255, 0.04)',
                    color: active ? 'var(--primary-gold, #C9A84C)' : 'var(--text-secondary)',
                    transition: 'all 0.2s ease',
                    userSelect: 'none',
                  }}
                >
                  <input
                    type="radio"
                    name={`${radioPrefix}_bottom_radio`}
                    checked={active}
                    onChange={() => handleSelectBasis(opt.id)}
                    style={{
                      accentColor: '#C9A84C',
                      cursor: 'pointer',
                      width: '15px',
                      height: '15px',
                    }}
                  />
                  <span>{opt.label}</span>
                </label>
              );
            })}
          </div>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginLeft: 'auto' }}>
            Reflected into: <strong style={{ color: 'var(--primary-gold, #C9A84C)' }}>Final Selected (Sq Ft)</strong>
          </span>
        </div>
      )}

      {/* Document-wise Land Area Breakdown (reflects Document 1 & Document 2 land areas separately) */}
      {landCards.length > 1 && (
        <div
          style={{
            marginTop: '16px',
            padding: '14px 18px',
            borderRadius: '8px',
            background: 'rgba(255, 255, 255, 0.03)',
            border: '1px solid rgba(201, 168, 76, 0.25)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: '700', color: 'var(--primary-gold, #C9A84C)' }}>
              Document-wise Land Area Breakdown ({landCards.length} Documents):
            </span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Reflecting Document 1 & Document 2 land areas separately
            </span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', fontSize: '0.85rem', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.1)', color: 'var(--text-secondary)' }}>
                  <th style={{ textAlign: 'left', padding: '6px 10px' }}>Document</th>
                  <th style={{ textAlign: 'right', padding: '6px 10px' }}>Land Extent ({basisLabels[currentBasis] || 'Selected'})</th>
                  <th style={{ textAlign: 'right', padding: '6px 10px' }}>Cost / Sqft</th>
                  <th style={{ textAlign: 'right', padding: '6px 10px' }}>Total Value</th>
                  <th style={{ textAlign: 'center', padding: '6px 10px', width: '100px' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {landCards.map((c, cIdx) => {
                  const store = getPerCardStore(formData);
                  const cRows = (store[String(cIdx)] || []);
                  const cRow = cRows.find(r => r.basis_of_valuation === currentBasis) || cRows.find(r => r.basis_of_valuation === 'final_selected') || {};
                  const cExtent = getExtentForCard(c, currentBasis) || cRow.land_extent_sqft || '—';
                  const cCost = cRow.cost_per_sqft || '—';
                  const cTotal = cRow.total_value ? `₹ ${Number(cRow.total_value).toLocaleString('en-IN')}` : '—';
                  const docName = c.document_name || c.description || `Document #${cIdx + 1}`;
                  const isRowSelected = activeCardChoice === String(cIdx);

                  return (
                    <tr
                      key={cIdx}
                      style={{
                        borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
                        background: isRowSelected ? 'rgba(59, 130, 246, 0.08)' : 'transparent',
                      }}
                    >
                      <td style={{ padding: '8px 10px', fontWeight: '600', color: 'var(--text-primary)' }}>
                        Document #{cIdx + 1}: {docName}
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', color: 'var(--primary-gold, #C9A84C)', fontWeight: '600' }}>
                        {cExtent} sqft
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', color: 'var(--text-primary)' }}>
                        {cCost !== '—' ? `₹ ${cCost}` : '—'}
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '700', color: 'var(--text-primary)' }}>
                        {cTotal}
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                        <button
                          type="button"
                          onClick={() => handleCardSelect(String(cIdx))}
                          style={{
                            padding: '3px 10px',
                            fontSize: '0.75rem',
                            borderRadius: '12px',
                            border: isRowSelected ? '1px solid #3b82f6' : '1px solid rgba(59, 130, 246, 0.4)',
                            background: isRowSelected ? '#2563eb' : 'rgba(59, 130, 246, 0.1)',
                            color: '#ffffff',
                            cursor: 'pointer',
                            fontWeight: '600',
                          }}
                        >
                          {isRowSelected ? 'Editing' : `Edit Doc #${cIdx + 1}`}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

const StructureValuationTable = () => {
  const { formData, setFormData } = useFormContext();

  const labels = {
    carpet_area: 'Carpet Area (Sq Ft)',
    plinth_area: 'Plinth Area (Sq Ft)',
    built_up_area: 'Built Up Area (Sq Ft)',
    super_built: 'Super Built (Sq Ft)',
    slab_area: 'Slab Area (Sq Ft)',
  };

  // Maps floor_details key → technicalDetails field name
  const techMapping = {
    carpet_area: 'carpet_area',
    plinth_area: 'plinth_area',
    built_up_area: 'built_up_area',
    super_built: 'super_built_up_area',
    slab_area: 'slab_area',
  };

  const ORDERED_KEYS = ['carpet_area', 'plinth_area', 'built_up_area', 'super_built', 'slab_area'];

  // Resolve building spec cards: prefer buildingMeasurements (merged) then fall back to buildingSpecCards
  const resolveSpecCards = (tech) => {
    const bmCards = Array.isArray(tech?.buildingMeasurements)
      ? tech.buildingMeasurements
      : (tech?.buildingMeasurements && typeof tech.buildingMeasurements === 'object'
          ? [tech.buildingMeasurements]
          : []);
    if (bmCards.length > 0) return bmCards;
    return Array.isArray(tech?.buildingSpecCards) ? tech.buildingSpecCards : [];
  };

  const specCards = resolveSpecCards(formData.technicalDetails);

  const activeCardChoice = formData.selected_building_spec_card || (specCards.length > 1 ? 'all' : '0');
  const selectedFloor = formData.structure_valuation_selected_floor || 'built_up_area';

  // Helper: get empty rows template
  const emptyRows = () => ORDERED_KEYS.map(k => ({
    floor_details: k,
    area_sqft: '',
    recommendation_of_funding: '',
    cost_per_sqft: '',
    total_value: '',
  }));

  // Helper: ensure rows array has all 5 keys in correct order
  const normalizeRows = (rows) => {
    const list = Array.isArray(rows) ? rows : [];
    return ORDERED_KEYS.map(k => {
      const found = list.find(r => r.floor_details === k);
      return found ? { ...found } : { floor_details: k, area_sqft: '', recommendation_of_funding: '', cost_per_sqft: '', total_value: '' };
    });
  };

  // Get per-floor store (keyed by floor choice string: 'all', '0', '1', ...)
  const getPerFloorStore = (prev) => prev.perFloorStructureValuations || {};

  // Get rows for a specific floor choice from per-floor store
  const getFloorRows = (prev, floorKey) => {
    const store = getPerFloorStore(prev);
    return store[floorKey] ? normalizeRows(store[floorKey]) : emptyRows();
  };

  // Helper: compute total area from buildingMeasurements for a given measurement field (actual/document/plan)
  const computeBuildingArea = (tech, measureField) => {
    const raw = tech?.buildingMeasurements;
    const cards = Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? [raw] : []);
    if (cards.length === 0) return '';
    const parseDim = (v) => {
      if (!v) return 0;
      const n = parseFloat(String(v).replace(/,/g, '').trim());
      return isNaN(n) || n < 0 ? 0 : n;
    };
    let totalArea = 0;
    cards.forEach((c) => {
      const n = parseDim(c.north?.[measureField]);
      const s = parseDim(c.south?.[measureField]);
      const e = parseDim(c.east?.[measureField]);
      const w = parseDim(c.west?.[measureField]);
      if (!n && !s && !e && !w) return;
      const length = n > 0 && s > 0 ? (n + s) / 2 : (n || s || 0);
      const width = e > 0 && w > 0 ? (e + w) / 2 : (e || w || 0);
      if (length > 0 && width > 0) totalArea += Math.round(length * width);
    });
    return totalArea > 0 ? String(totalArea) : '';
  };

  // Helper: get the area for a floor_details key from the chosen basis and chosen floor
  const getAreaForBasis = (key, basis, prev, floorChoice) => {
    const tech = prev.technicalDetails || {};
    const flatKey = techMapping[key];
    const specList = resolveSpecCards(tech);
    const choice = floorChoice !== undefined ? floorChoice : (prev.selected_building_spec_card || (specList.length > 1 ? 'all' : '0'));

    // Map basis to measurement field
    const measureField = basis === 'as_per_actual' ? 'actual' : basis === 'as_per_documents' ? 'document' : 'plan';
    const computedBuildingArea = computeBuildingArea(tech, measureField);

    // If 'all' (combined sum across all floors)
    if (choice === 'all' && specList.length > 0) {
      if (key === 'built_up_area' && computedBuildingArea) {
        return computedBuildingArea;
      }
      let sum = 0;
      let hasAny = false;
      specList.forEach((c) => {
        const val = parseFloat(String(c[flatKey] || '').replace(/,/g, '').trim());
        if (!isNaN(val) && val > 0) {
          sum += val;
          hasAny = true;
        }
      });
      if (hasAny) return String(Math.round(sum));
      return '';
    }

    // Specific floor index chosen (e.g. '0', '1', etc.)
    const floorIdx = parseInt(choice, 10);
    if (!isNaN(floorIdx)) {
      if (specList[floorIdx]) {
        const floorVal = specList[floorIdx][flatKey];
        return floorVal !== undefined && floorVal !== null && floorVal !== '' ? String(floorVal) : '';
      }
      return '';
    }

    // Default fallback if only 1 floor exists or flat fields
    if (specList.length === 1) {
      const floorVal = specList[0]?.[flatKey];
      return floorVal !== undefined && floorVal !== null && floorVal !== '' ? String(floorVal) : '';
    }
    return tech[flatKey] || '';
  };

  // Expose computed building areas for display
  const computedBuildingAreas = {
    as_per_actual: computeBuildingArea(formData.technicalDetails, 'actual'),
    as_per_documents: computeBuildingArea(formData.technicalDetails, 'document'),
    as_per_plan: computeBuildingArea(formData.technicalDetails, 'plan'),
  };

  // Apply basis fill only for area_sqft (preserving per-floor cost/funding/total values)
  const applyBasisFill = (prev, basis, floorChoice) => {
    const specList = resolveSpecCards(prev.technicalDetails);
    const choice = floorChoice !== undefined ? floorChoice : (prev.selected_building_spec_card || (specList.length > 1 ? 'all' : '0'));
    // Load the target floor's existing rows (preserving cost, funding, total)
    const existingRows = getFloorRows(prev, choice);
    const updated = existingRows.map(row => {
      const areaVal = getAreaForBasis(row.floor_details, basis, prev, choice);
      const area = parseFloat(String(areaVal).replace(/,/g, '')) || 0;
      const cost = parseFloat(String(row.cost_per_sqft || '').replace(/,/g, '')) || 0;
      let total = row.total_value;
      if (area > 0 && cost > 0) {
        const fundingStr = String(row.recommendation_of_funding || '').replace('%', '').trim();
        let pct = 1;
        if (fundingStr !== '') {
          const num = parseFloat(fundingStr);
          if (!isNaN(num) && num >= 0) pct = num / 100;
        }
        total = String(Math.round(area * cost * pct));
      }
      return { ...row, area_sqft: areaVal, total_value: total };
    });
    const newStore = { ...getPerFloorStore(prev), [choice]: updated };
    return { ...prev, structureValuations: updated, selected_building_spec_card: choice, perFloorStructureValuations: newStore };
  };

  const ORDERED_KEYS_CONST = ORDERED_KEYS;

  // Ensure structureValuations rows are populated with active floor's values
  useEffect(() => {
    setFormData(prev => {
      const currentChoice = prev.selected_building_spec_card || (specCards.length > 1 ? 'all' : '0');
      const basis = prev.structure_valuation_basis || 'as_per_actual';
      return applyBasisFill(prev, basis, currentChoice);
    });
  }, [specCards.length]);

  // handleCellChange: save changes into BOTH structureValuations AND the per-floor store
  const handleCellChange = (idx, field, val) => {
    setFormData(prev => {
      const currentChoice = prev.selected_building_spec_card || (specCards.length > 1 ? 'all' : '0');
      const list = [...(prev.structureValuations || [])];
      const cur = { ...(list[idx] || {}) };
      cur[field] = val;

      // Automatically calculate total value
      if (field === 'area_sqft' || field === 'cost_per_sqft' || field === 'recommendation_of_funding') {
        const area = parseFloat(String(cur.area_sqft || '').replace(/,/g, '')) || 0;
        const cost = parseFloat(String(cur.cost_per_sqft || '').replace(/,/g, '')) || 0;
        if (area > 0 && cost > 0) {
          const fundingStr = String(cur.recommendation_of_funding || '').replace('%', '').trim();
          let pct = 1;
          if (fundingStr !== '') {
            const num = parseFloat(fundingStr);
            if (!isNaN(num) && num >= 0) {
              pct = num / 100;
            }
          }
          cur.total_value = String(Math.round(area * cost * pct));
        } else if (!cur.area_sqft || !cur.cost_per_sqft) {
          if (field === 'area_sqft' && !val) cur.total_value = '';
          if (field === 'cost_per_sqft' && !val) cur.total_value = '';
        }
      }

      list[idx] = cur;
      // Also persist into the per-floor store so switching floors preserves data
      const newStore = { ...getPerFloorStore(prev), [currentChoice]: list };
      return { ...prev, structureValuations: list, perFloorStructureValuations: newStore };
    });
  };

  const handleBasisSelect = (basis) => {
    setFormData(prev => {
      const currentChoice = prev.selected_building_spec_card || (specCards.length > 1 ? 'all' : '0');
      const withBasis = { ...prev, structure_valuation_basis: basis };
      return applyBasisFill(withBasis, basis, currentChoice);
    });
  };

  // handleFloorSelect: save current floor data into store, then load target floor data with its reflected areas
  const handleFloorSelect = (floorChoice) => {
    setFormData(prev => {
      const currentChoice = prev.selected_building_spec_card || (specCards.length > 1 ? 'all' : '0');
      // Save current floor's rows into the store
      const store = getPerFloorStore(prev);
      const savedStore = { ...store, [currentChoice]: normalizeRows(prev.structureValuations) };
      const prevWithSavedStore = { ...prev, perFloorStructureValuations: savedStore, selected_building_spec_card: floorChoice };
      const basis = prev.structure_valuation_basis || 'as_per_actual';
      return applyBasisFill(prevWithSavedStore, basis, floorChoice);
    });
  };

  const handleSelectFloor = (floorKey) => {
    setFormData(prev => ({
      ...prev,
      structure_valuation_selected_floor: floorKey,
    }));
  };

  const syncAllFromTechnical = () => {
    const basis = formData.structure_valuation_basis || 'as_per_actual';
    const floorChoice = formData.selected_building_spec_card || (specCards.length > 1 ? 'all' : '0');
    setFormData(prev => applyBasisFill(prev, basis, floorChoice));
  };

  const currentBasis = formData.structure_valuation_basis || 'as_per_actual';

  const basisOptions = [
    { id: 'as_per_actual', label: 'As Per Actual' },
    { id: 'as_per_documents', label: 'As Per Documents' },
    { id: 'as_per_plan', label: 'As Per Plan' },
  ];

  return (
    <div style={{ marginBottom: '10px' }}>
      {/* Status line */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          {computedBuildingAreas.as_per_actual || computedBuildingAreas.as_per_documents || computedBuildingAreas.as_per_plan
            ? `Built-Up area computed from Building Measurements · Actual: ${computedBuildingAreas.as_per_actual || '—'} · Docs: ${computedBuildingAreas.as_per_documents || '—'} · Plan: ${computedBuildingAreas.as_per_plan || '—'} sq ft`
            : 'Enter Building Measurements in Technical tab or type Area directly below'}
        </span>
        <button
          type="button"
          onClick={syncAllFromTechnical}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 12px', borderRadius: '4px', background: 'rgba(201,168,76,0.12)', border: '1px solid rgba(201,168,76,0.4)', color: 'var(--primary-gold,#C9A84C)', fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer' }}
          title="Re-apply areas from current basis & specification selection"
        >
          ▶ Reflect Now
        </button>
      </div>

      {/* Basis selection pills */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
        <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: '600' }}>Basis:</span>
        {basisOptions.map(opt => {
          const active = currentBasis === opt.id;
          const computedArea = computedBuildingAreas[opt.id];
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleBasisSelect(opt.id)}
              title={computedArea ? `Auto-computed Built-Up Area: ${computedArea} sq ft` : ''}
              style={{
                padding: '5px 14px',
                borderRadius: '16px',
                fontSize: '0.8rem',
                fontWeight: '600',
                cursor: 'pointer',
                border: active ? '1px solid #3b82f6' : '1px solid rgba(255,255,255,0.15)',
                background: active ? '#2563eb' : 'rgba(255,255,255,0.06)',
                color: active ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.2s ease',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              {opt.label}
              {computedArea && (
                <span style={{ fontSize: '0.7rem', opacity: 0.8, fontWeight: 500 }}>
                  ({computedArea} ft²)
                </span>
              )}
            </button>
          );
        })}
        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: '4px' }}>
          — Manual entry allowed · Click "Reflect Now" to auto-fill
        </span>
      </div>

      {/* Building Specification selection option (when more than 1 floor is added in Technical tab) */}
      {specCards.length > 1 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            flexWrap: 'wrap',
            marginBottom: '16px',
            padding: '10px 16px',
            borderRadius: '8px',
            background: 'rgba(201, 168, 76, 0.08)',
            border: '1px solid rgba(201, 168, 76, 0.35)',
          }}
        >
          <span style={{ fontSize: '0.85rem', fontWeight: '700', color: 'var(--primary-gold, #C9A84C)' }}>
            Building Specification ({specCards.length} Floors Added):
          </span>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => handleFloorSelect('all')}
              style={{
                padding: '5px 14px',
                borderRadius: '16px',
                fontSize: '0.8rem',
                fontWeight: '700',
                cursor: 'pointer',
                border: activeCardChoice === 'all' ? '1px solid #C9A84C' : '1px solid rgba(255,255,255,0.15)',
                background: activeCardChoice === 'all' ? 'var(--primary-gold, #C9A84C)' : 'rgba(255,255,255,0.06)',
                color: activeCardChoice === 'all' ? '#000000' : 'var(--text-secondary)',
                transition: 'all 0.2s ease',
              }}
            >
              ✦ All Floors (Combined Sum)
            </button>
            {specCards.map((c, idx) => {
              const isActive = activeCardChoice === String(idx);
              const label = c.spec_description
                ? `Floor #${idx + 1}: ${c.spec_description}`
                : c.spec_document_number
                  ? `Floor #${idx + 1}: ${c.spec_document_number}`
                  : c.description
                    ? `Floor #${idx + 1}: ${c.description}`
                    : c.document_number
                      ? `Floor #${idx + 1}: ${c.document_number}`
                      : `Floor #${idx + 1}`;
              return (
                <button
                  key={c.id || idx}
                  type="button"
                  onClick={() => handleFloorSelect(String(idx))}
                  style={{
                    padding: '5px 14px',
                    borderRadius: '16px',
                    fontSize: '0.8rem',
                    fontWeight: '600',
                    cursor: 'pointer',
                    border: isActive ? '1px solid #3b82f6' : '1px solid rgba(255,255,255,0.15)',
                    background: isActive ? '#2563eb' : 'rgba(255,255,255,0.06)',
                    color: isActive ? '#ffffff' : 'var(--text-secondary)',
                    transition: 'all 0.2s ease',
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: 'auto' }}>
            Click a floor to load its values
          </span>
        </div>
      )}

      {/* Structure Valuation Table */}
      <div style={{ overflowX: 'auto', marginBottom: '10px' }}>
        <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '10px' }}>
          <thead>
            <tr>
              <th style={{ textAlign: 'left', color: 'var(--text-primary)', fontWeight: '600', paddingBottom: '10px' }}>Floor Details</th>
              <th style={{ textAlign: 'left', color: 'var(--text-primary)', fontWeight: '600', paddingBottom: '10px' }}>Area (Sq Ft)</th>
              <th style={{ textAlign: 'left', color: 'var(--text-primary)', fontWeight: '600', paddingBottom: '10px' }}>Recommendation<br />Of Funding</th>
              <th style={{ textAlign: 'left', color: 'var(--text-primary)', fontWeight: '600', paddingBottom: '10px' }}>Cost Per Sft</th>
              <th style={{ textAlign: 'left', color: 'var(--text-primary)', fontWeight: '600', paddingBottom: '10px' }}>Total Value</th>
            </tr>
          </thead>
          <tbody>
            {(formData.structureValuations || []).map((row, idx) => {
              const isSelected = selectedFloor === row.floor_details;
              return (
                <tr
                  key={row.floor_details || idx}
                  style={{
                    background: isSelected ? 'rgba(201, 168, 76, 0.08)' : 'transparent',
                    borderRadius: '6px',
                    transition: 'background 0.2s ease',
                  }}
                >
                  <td style={{ fontSize: '0.95rem', fontWeight: '600', color: 'var(--text-primary)', paddingRight: '15px', whiteSpace: 'nowrap' }}>
                    <label
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '10px',
                        cursor: 'pointer',
                        width: '100%',
                        userSelect: 'none',
                      }}
                    >
                      <input
                        type="radio"
                        name="structure_valuation_floor_select"
                        checked={isSelected}
                        onChange={() => handleSelectFloor(row.floor_details)}
                        style={{
                          width: '18px',
                          height: '18px',
                          accentColor: '#C9A84C',
                          cursor: 'pointer',
                          flexShrink: 0,
                        }}
                      />
                      <span style={{ color: isSelected ? 'var(--primary-gold, #C9A84C)' : 'inherit', fontWeight: isSelected ? '700' : '600' }}>
                        {labels[row.floor_details] || row.floor_details}
                      </span>
                      {isSelected && (
                        <span
                          style={{
                            fontSize: '0.7rem',
                            padding: '2px 8px',
                            borderRadius: '12px',
                            background: 'rgba(201, 168, 76, 0.2)',
                            border: '1px solid rgba(201, 168, 76, 0.5)',
                            color: 'var(--primary-gold, #C9A84C)',
                            fontWeight: '700',
                            marginLeft: '4px',
                          }}
                        >
                          Selected
                        </span>
                      )}
                    </label>
                  </td>
                  <td>
                    <input
                      type="text"
                      className={styles.inputField}
                      placeholder="Area"
                      value={row.area_sqft || ''}
                      onChange={(e) => handleCellChange(idx, 'area_sqft', e.target.value)}
                      style={isSelected ? { borderColor: 'rgba(201, 168, 76, 0.6)', fontWeight: '600' } : undefined}
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      className={styles.inputField}
                      placeholder="%"
                      value={row.recommendation_of_funding || ''}
                      onChange={(e) => handleCellChange(idx, 'recommendation_of_funding', e.target.value)}
                      style={isSelected ? { borderColor: 'rgba(201, 168, 76, 0.6)' } : undefined}
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      className={styles.inputField}
                      placeholder="Cost"
                      value={row.cost_per_sqft || ''}
                      onChange={(e) => handleCellChange(idx, 'cost_per_sqft', e.target.value)}
                      style={isSelected ? { borderColor: 'rgba(201, 168, 76, 0.6)' } : undefined}
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      className={styles.inputField}
                      placeholder="Total"
                      value={row.total_value || ''}
                      onChange={(e) => handleCellChange(idx, 'total_value', e.target.value)}
                      style={
                        isSelected
                          ? { borderColor: 'rgba(201, 168, 76, 0.6)', fontWeight: '700', color: 'var(--primary-gold, #C9A84C)' }
                          : undefined
                      }
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Interactive "Provide Selection Option For Structure Valuation" component */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '14px',
          marginTop: '12px',
          marginBottom: '15px',
          padding: '12px 18px',
          borderRadius: '8px',
          background: 'rgba(201, 168, 76, 0.08)',
          border: '1px solid rgba(201, 168, 76, 0.3)',
          flexWrap: 'wrap',
        }}
      >
        <span style={{ fontSize: '0.9rem', fontWeight: '700', color: 'var(--text-primary)' }}>
          Provide Selection Option For Structure Valuation:
        </span>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          {ORDERED_KEYS.map((key) => {
            const active = selectedFloor === key;
            return (
              <label
                key={key}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  cursor: 'pointer',
                  padding: '6px 14px',
                  borderRadius: '20px',
                  fontSize: '0.85rem',
                  fontWeight: active ? '700' : '500',
                  border: active ? '1px solid #C9A84C' : '1px solid rgba(255, 255, 255, 0.15)',
                  background: active ? 'rgba(201, 168, 76, 0.22)' : 'rgba(255, 255, 255, 0.04)',
                  color: active ? 'var(--primary-gold, #C9A84C)' : 'var(--text-secondary)',
                  transition: 'all 0.2s ease',
                  userSelect: 'none',
                }}
              >
                <input
                  type="radio"
                  name="structure_valuation_bottom_radio"
                  checked={active}
                  onChange={() => handleSelectFloor(key)}
                  style={{
                    accentColor: '#C9A84C',
                    cursor: 'pointer',
                    width: '15px',
                    height: '15px',
                  }}
                />
                <span>{labels[key]}</span>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* Dynamic Amenities Valuation Table */
const AmenitiesTable = () => {
  const { formData, updateTableRow, addTableRow, removeTableRow } = useFormContext();
  const rows = formData.amenityValuations;

  const addRow = () => {
    addTableRow('amenityValuations', { amenity_name: '', amenity_value: '' });
  };

  const removeRow = (index) => {
    if (rows.length > 1) removeTableRow('amenityValuations', index);
  };

  return (
    <div>
      <div style={{ overflowX: 'auto', marginBottom: '12px' }}>
        <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '10px' }}>
          <thead>
            <tr>
              <th style={{ textAlign: 'left', color: 'var(--text-primary)', fontWeight: '600', paddingBottom: '10px', width: '55%' }}>Description</th>
              <th style={{ textAlign: 'left', color: 'var(--text-primary)', fontWeight: '600', paddingBottom: '10px' }}>Rs</th>
              <th style={{ width: '36px' }}></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr key={idx}>
                <td>
                  <input
                    type="text"
                    className={styles.inputField}
                    placeholder="Enter Description"
                    value={row.amenity_name}
                    onChange={e => updateTableRow('amenityValuations', idx, 'amenity_name', e.target.value)}
                  />
                </td>
                <td>
                  <input
                    type="text"
                    className={styles.inputField}
                    placeholder="â‚¹ Amount"
                    value={row.amenity_value}
                    onChange={e => updateTableRow('amenityValuations', idx, 'amenity_value', e.target.value)}
                  />
                </td>
                <td style={{ verticalAlign: 'middle', paddingLeft: '4px' }}>
                  {rows.length > 1 && (
                    <button
                      onClick={() => removeRow(idx)}
                      title="Remove row"
                      style={{ background: 'transparent', border: '1px solid var(--border-color)', color: 'var(--text-muted)', borderRadius: '50%', width: '28px', height: '28px', cursor: 'pointer', fontSize: '1rem', lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >Ã—</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        onClick={addRow}
        style={{ background: 'var(--gradient-gold)', color: 'var(--bg-primary)', border: 'none', padding: '8px 18px', borderRadius: 'var(--border-radius)', fontWeight: '700', fontFamily: 'var(--font-heading)', cursor: 'pointer', boxShadow: 'var(--shadow-gold)', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '6px' }}
      >
        + Add Amenity
      </button>
    </div>
  );
};

// ─── Auto-computed Final Valuation Fields ───────────────────────────────────
const FinalValuationAutoFields = () => {
  const { formData, setFormData } = useFormContext();

  // ── Resolve land market total ──────────────────────────────────────────────
  const getLandMarket = () => {
    const rawLand = formData.technicalDetails?.landMeasurements;
    const cards = Array.isArray(rawLand) ? rawLand : (rawLand && typeof rawLand === 'object' ? [rawLand] : []);
    const perCard = formData.perCardLandExtentValuations;
    if (cards.length > 1 && perCard?.['all']) {
      const row = perCard['all'].find(r => r.basis_of_valuation === 'final_selected');
      if (row?.total_value) return parseFloat(row.total_value) || 0;
    }
    const row = (formData.landExtentValuations || []).find(r => r.basis_of_valuation === 'final_selected');
    return parseFloat(row?.total_value) || 0;
  };

  // ── Resolve guideline land total ───────────────────────────────────────────
  const getGuidelineLand = () => {
    const rawLand = formData.technicalDetails?.landMeasurements;
    const cards = Array.isArray(rawLand) ? rawLand : (rawLand && typeof rawLand === 'object' ? [rawLand] : []);
    const perCard = formData.perCardGuidelineLandExtentValuations;
    if (cards.length > 1 && perCard?.['all']) {
      const row = perCard['all'].find(r => r.basis_of_valuation === 'final_selected');
      if (row?.total_value) return parseFloat(row.total_value) || 0;
    }
    const row = (formData.guidelineLandExtentValuations || []).find(r => r.basis_of_valuation === 'final_selected');
    return parseFloat(row?.total_value) || 0;
  };

  // ── Resolve structure market total ────────────────────────────────────────
  const getStructureMarket = () => {
    const selectedFloorKey = formData.structure_valuation_selected_floor || 'built_up_area';
    const rawBm = formData.technicalDetails?.buildingMeasurements;
    const cards = Array.isArray(rawBm) ? rawBm : (rawBm && typeof rawBm === 'object' ? [rawBm] : []);
    const perFloor = formData.perFloorStructureValuations;
    if (cards.length > 1 && perFloor?.['all']) {
      const row = perFloor['all'].find(r => r.floor_details === selectedFloorKey);
      if (row?.total_value) return parseFloat(row.total_value) || 0;
    }
    const row = (formData.structureValuations || []).find(r => r.floor_details === selectedFloorKey);
    return parseFloat(row?.total_value) || 0;
  };

  // ── Resolve amenities total ───────────────────────────────────────────────
  const getAmenitiesTotal = () =>
    (formData.amenityValuations || [])
      .filter(a => a.amenity_name?.trim() || a.amenity_value || a.total_value)
      .reduce((s, a) => s + (parseFloat(String(a.amenity_value ?? a.total_value ?? '').replace(/,/g, '')) || 0), 0);

  // ── Compute values ────────────────────────────────────────────────────────
  const landMarket      = getLandMarket();
  const structureMarket = getStructureMarket();
  const amenitiesTotal  = getAmenitiesTotal();
  const guidelineLand   = getGuidelineLand();

  const finalMarket    = landMarket + structureMarket + amenitiesTotal;
  const finalGuideline = guidelineLand;
  const realisedValue  = finalMarket > 0 ? Math.round(finalMarket * 0.9) : 0;
  const distressValue  = finalMarket > 0 ? Math.round(finalMarket * 0.8) : 0;

  // ── Persist computed values into formData so PDF/API can read them ─────────
  React.useEffect(() => {
    if (finalMarket > 0 || finalGuideline > 0) {
      setFormData(prev => ({
        ...prev,
        finalValuation: {
          ...prev.finalValuation,
          final_market_value:    finalMarket    > 0 ? String(finalMarket)    : prev.finalValuation?.final_market_value    || '',
          final_guideline_value: finalGuideline > 0 ? String(finalGuideline) : prev.finalValuation?.final_guideline_value || '',
          distress_value:        realisedValue  > 0 ? String(realisedValue)  : prev.finalValuation?.distress_value        || '',
          forced_sale_value:     distressValue  > 0 ? String(distressValue)  : prev.finalValuation?.forced_sale_value     || '',
          depreciated_cost:      'N/A',
        },
      }));
    }
  }, [finalMarket, finalGuideline, realisedValue, distressValue]);

  const fmt = (n) => n > 0 ? '₹ ' + n.toLocaleString('en-IN') : '';

  const autoInputStyle = {
    width: '100%',
    background: 'rgba(184,134,11,0.04)',
    borderColor: 'rgba(184,134,11,0.3)',
    fontWeight: 600,
  };

  const fv = formData.finalValuation || {};
  const fields = [
    { key: 'final_market_value',    label: 'Final Valuation',   autoVal: finalMarket > 0 ? String(finalMarket) : '',       hint: 'Market Value (Land + Structure + Amenities)' },
    { key: 'final_guideline_value', label: 'Final Guide Value', autoVal: finalGuideline > 0 ? String(finalGuideline) : '', hint: 'Guideline Land Value' },
    { key: 'distress_value',        label: 'Realised Value',    autoVal: realisedValue > 0 ? String(realisedValue) : '',   hint: '90% of Final Valuation' },
    { key: 'forced_sale_value',     label: 'Distress Value',    autoVal: distressValue > 0 ? String(distressValue) : '',   hint: '80% of Final Valuation' },
    { key: 'depreciated_cost',      label: 'Depreciation Cost', autoVal: 'N/A',                                            hint: 'Not applicable' },
  ];

  return (
    <div className={styles.formGrid}>
      {fields.map(({ key, label, autoVal, hint }) => {
        const currentVal = fv[key] !== undefined && fv[key] !== null ? fv[key] : autoVal;
        return (
          <div key={label} className={styles.inputStack}>
            <label className={styles.label} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {label}
              <span style={{ fontSize: '0.7rem', padding: '1px 6px', borderRadius: '8px', background: 'rgba(184,134,11,0.1)', color: 'var(--primary-gold,#B8860B)', border: '1px solid rgba(184,134,11,0.2)', fontWeight: 600 }}>Auto / Manual</span>
            </label>
            <div className={styles.fieldWrapper}>
              <input
                type="text"
                className={styles.inputField}
                value={currentVal}
                onChange={(e) => {
                  const val = e.target.value;
                  setFormData((prev) => ({
                    ...prev,
                    finalValuation: {
                      ...prev.finalValuation,
                      [key]: val,
                    },
                  }));
                }}
                placeholder="—"
                title={hint}
                style={autoInputStyle}
              />
            </div>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '3px' }}>{hint}</span>
          </div>
        );
      })}
    </div>
  );
};

const FinalValueChartTable = () => {
  const { formData, setFormData } = useFormContext();

  // ── Land Value ──────────────────────────────────────────────────────────────
  const landFinalRow = (() => {
    const rawLand = formData.technicalDetails?.landMeasurements;
    const cards = Array.isArray(rawLand) ? rawLand : (rawLand && typeof rawLand === 'object' ? [rawLand] : []);
    const perCard = formData.perCardLandExtentValuations;
    if (cards.length > 1 && perCard && perCard['all']) {
      const allFinal = perCard['all'].find(r => r.basis_of_valuation === 'final_selected');
      if (allFinal?.total_value) return allFinal;
    }
    return (formData.landExtentValuations || []).find(
      r => r.basis_of_valuation === 'final_selected'
    );
  })();
  const landMarket = landFinalRow?.total_value || '';

  const guidelineLandFinalRow = (() => {
    const rawLand = formData.technicalDetails?.landMeasurements;
    const cards = Array.isArray(rawLand) ? rawLand : (rawLand && typeof rawLand === 'object' ? [rawLand] : []);
    const perCard = formData.perCardGuidelineLandExtentValuations;
    if (cards.length > 1 && perCard && perCard['all']) {
      const allFinal = perCard['all'].find(r => r.basis_of_valuation === 'final_selected');
      if (allFinal?.total_value) return allFinal;
    }
    return (formData.guidelineLandExtentValuations || []).find(
      r => r.basis_of_valuation === 'final_selected'
    );
  })();
  const guidelineLandMarket = guidelineLandFinalRow?.total_value || '';

  // ── Structure Value ──────────────────────────────────────────────────────────
  const selectedFloorKey = formData.structure_valuation_selected_floor || 'built_up_area';
  const structureRow = (() => {
    const rawBm = formData.technicalDetails?.buildingMeasurements;
    const cards = Array.isArray(rawBm) ? rawBm : (rawBm && typeof rawBm === 'object' ? [rawBm] : []);
    const perFloor = formData.perFloorStructureValuations;
    if (cards.length > 1 && perFloor && perFloor['all']) {
      const allRow = perFloor['all'].find(r => r.floor_details === selectedFloorKey);
      if (allRow?.total_value) return allRow;
    }
    return (formData.structureValuations || []).find(
      r => r.floor_details === selectedFloorKey
    );
  })();
  const structureMarket = structureRow?.total_value || '';

  // ── Amenities ────────────────────────────────────────────────────────────────
  const amenities = (formData.amenityValuations || []).filter(
    a => a.amenity_name?.trim() !== '' || a.amenity_value || a.total_value
  );

  // ── Compute totals ────────────────────────────────────────────────────────
  const toNum = (v) => { const n = parseFloat(String(v || '').replace(/,/g, '')); return isNaN(n) ? 0 : n; };

  const landNum      = toNum(landMarket);
  const structureNum = toNum(structureMarket);
  const totalAmenities = amenities.reduce((s, a) => s + toNum(a.amenity_value ?? a.total_value), 0);

  const totalValue    = landNum + structureNum + totalAmenities;
  const realisedValue = totalValue > 0 ? Math.round(totalValue * 0.9) : 0;
  const distressValue = totalValue > 0 ? Math.round(totalValue * 0.8) : 0;

  const guidelineNum  = toNum(guidelineLandMarket);

  // ── Helper: format a value for display ──────────────────────────────────────
  const fmt = (v) => {
    if (!v && v !== 0) return '';
    const n = parseFloat(String(v).replace(/,/g, ''));
    if (isNaN(n) || n === 0) return '';
    return '₹ ' + n.toLocaleString('en-IN');
  };

  const readOnlyStyle = {
    background: '#fffbf0',
    border: '1px solid #e8d5a3',
    color: 'var(--text-primary)',
    fontWeight: '500',
  };

  const summaryStyle = {
    background: 'rgba(184,134,11,0.07)',
    border: '1px solid rgba(184,134,11,0.35)',
    color: 'var(--primary-gold, #B8860B)',
    fontWeight: '700',
  };

  const chartOverrides = formData.finalValueChartOverrides || {};

  const renderCell = (cellKey, val, isSummary = false) => {
    const overrideVal = chartOverrides[cellKey];
    const displayVal = overrideVal !== undefined && overrideVal !== null
      ? overrideVal
      : fmt(val);
    return (
      <input
        type="text"
        className={styles.inputField}
        value={displayVal}
        placeholder="₹ 0"
        onChange={(e) => {
          const nextVal = e.target.value;
          setFormData((prev) => ({
            ...prev,
            finalValueChartOverrides: {
              ...(prev.finalValueChartOverrides || {}),
              [cellKey]: nextVal,
            },
          }));
        }}
        style={isSummary ? summaryStyle : (displayVal ? readOnlyStyle : {})}
      />
    );
  };

  // ── Build rows ───────────────────────────────────────────────────────────────
  const fixedRows = [
    { key: 'land',      label: 'Land Value',       market: landNum,       guideline: guidelineNum, summary: false },
    { key: 'structure', label: 'Structure Value',  market: structureNum,  guideline: '',           summary: false },
    { key: 'amenities', label: 'Total Amenities',  market: totalAmenities,guideline: '',           summary: false },
    { key: 'total',     label: 'Total Value',      market: totalValue,    guideline: guidelineNum, summary: true  },
    { key: 'realised',  label: 'Realised Value',   market: realisedValue, guideline: '',           summary: true  },
    { key: 'distress',  label: 'Distress Value',   market: distressValue, guideline: '',           summary: true  },
  ];

  const allRows = fixedRows;

  return (
    <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '10px' }}>
      <thead>
        <tr>
          <th style={{ textAlign: 'left', color: 'var(--text-primary)', fontWeight: '600', paddingBottom: '10px' }}>Description</th>
          <th style={{ textAlign: 'left', color: 'var(--text-primary)', fontWeight: '600', paddingBottom: '10px' }}>Market Value (₹)</th>
          <th style={{ textAlign: 'left', color: 'var(--text-primary)', fontWeight: '600', paddingBottom: '10px' }}>Guideline Value (₹)</th>
        </tr>
      </thead>
      <tbody>
        {allRows.map((row, idx) => (
          <tr key={idx} style={{ background: row.summary ? 'rgba(184,134,11,0.04)' : 'transparent' }}>
            <td style={{ fontSize: '0.95rem', fontWeight: row.summary ? '700' : '600', color: row.summary ? 'var(--primary-gold,#B8860B)' : 'var(--text-primary)', paddingRight: '15px' }}>{row.label}</td>
            <td>{renderCell(`${row.key}_market`, row.market, row.summary)}</td>
            <td>{renderCell(`${row.key}_guideline`, row.guideline, row.summary)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

/* Repeatable Photo Groups: each section has a note/manual details box and a complete Photos card */
const PhotoGroupSectionList = () => {
  const {
    formData,
    addPhotoGroup,
    removePhotoGroup,
    updatePhotoGroupNote,
    addPhotoToGroup,
    addPhotosToGroup,
    removePhotoFromGroup,
    updatePhotoInGroup,
    setFormData,
  } = useFormContext();

  const photoGroups = (formData.photoGroups && formData.photoGroups.length > 0)
    ? formData.photoGroups
    : [{
      id: 1,
      note: formData.photo_graphs_note || (Array.isArray(formData.photo_graphs_notes) ? formData.photo_graphs_notes[0] : '') || '',
      photos: formData.photos && formData.photos.length > 0 ? formData.photos : [{
        id: 1,
        file: null,
        preview: null,
        description: '',
        latitude: '',
        longitude: '',
        locality: '',
        region: '',
        bearing_degrees: '',
        bearing_direction: '',
        captured_at: '',
      }],
    }];

  const cardinalFromDegrees = (deg) => {
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(Number(deg) / 45) % 8] || '';
  };

  const handleFile = (groupId, photoId, e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;

    const locality = formData.propertyIdentification?.locality_name || '';
    const region = formData.propertyIdentification?.state || formData.propertyIdentification?.district || '';
    const captured_at = new Date().toISOString();

    Promise.all(
      files.map(
        (file, idx) =>
          new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (ev) =>
              resolve({
                id: Date.now() + idx + Math.random(),
                file,
                preview: ev.target.result,
                photo: ev.target.result,
                captured_at,
                locality,
                region,
              });
            reader.onerror = () =>
              resolve({
                id: Date.now() + idx + Math.random(),
                file,
                preview: URL.createObjectURL(file),
                captured_at,
                locality,
                region,
              });
            reader.readAsDataURL(file);
          })
      )
    ).then((entries) => {
      addPhotosToGroup(groupId, photoId, entries);

      const applyGpsToEntries = (lat, lon, heading) => {
        const bearing = heading != null && !Number.isNaN(heading) ? Math.round(heading) : '';
        const gpsUpdates = {
          latitude: roundCoord(lat),
          longitude: roundCoord(lon),
          bearing_degrees: bearing !== '' ? String(bearing) : '',
          bearing_direction: bearing !== '' ? cardinalFromDegrees(bearing) : '',
        };
        setFormData(prev => {
          const groups = prev.photoGroups || [];
          const entryIds = new Set(entries.map(en => en.id));
          const nextGroups = groups.map(g => {
            if (g.id !== groupId) return g;
            return {
              ...g,
              photos: (g.photos || []).map(p =>
                (p.id === photoId || entryIds.has(p.id)) ? { ...p, ...gpsUpdates } : p
              ),
            };
          });
          return {
            ...prev,
            photoGroups: nextGroups,
            photos: nextGroups.flatMap(g => (g.photos || []).map(p => ({ ...p, group_id: g.id, group_note: g.note || '' }))),
          };
        });
      };

      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => applyGpsToEntries(pos.coords.latitude, pos.coords.longitude, pos.coords.heading),
          () => {
            const lat = formData.locationDetails?.latitude || formData.locationDetails?.manual_latitude;
            const lon = formData.locationDetails?.longitude || formData.locationDetails?.manual_longitude;
            if (lat && lon) applyGpsToEntries(lat, lon, null);
          },
          { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
        );
      } else {
        const lat = formData.locationDetails?.latitude || formData.locationDetails?.manual_latitude;
        const lon = formData.locationDetails?.longitude || formData.locationDetails?.manual_longitude;
        if (lat && lon) applyGpsToEntries(lat, lon, null);
      }
    });
  };

  const handleDesc = (groupId, photoId, value) => {
    updatePhotoInGroup(groupId, photoId, { description: value });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', marginBottom: '25px' }}>
      {photoGroups.map((group, gIdx) => {
        const isFirst = gIdx === 0;
        return (
          <div key={group.id} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {/* Header row for this photo group */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
              {isFirst ? (
                <>
                  <h1 className={styles.pageTitle} style={{ margin: 0, color: 'var(--accent-gold, #C9A84C)', whiteSpace: 'nowrap' }}>
                    Photo Graphs
                  </h1>
                  {/* Top + button: creates a complete new Photo Section below */}
                  <button
                    type="button"
                    onClick={addPhotoGroup}
                    title="Add another Photo Section below"
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '50%',
                      background: 'var(--gradient-gold, linear-gradient(135deg,#C9A84C 0%,#E0C77D 100%))',
                      color: '#1a1a1a',
                      border: 'none',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      boxShadow: '0 2px 10px rgba(201,168,76,0.35)',
                      flexShrink: 0,
                      transition: 'transform 0.15s ease',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.08)')}
                    onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
                  >
                    <Plus size={22} strokeWidth={2.5} />
                  </button>
                </>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <h2 className={styles.sectionHeading} style={{ margin: 0, color: 'var(--accent-gold, #C9A84C)', fontSize: '1.35rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
                    Photo Graphs {gIdx + 1}
                  </h2>
                </div>
              )}

              {/* Note / manual details box for this section */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 300px', maxWidth: '520px' }}>
                <input
                  type="text"
                  placeholder="Enter manual details / note..."
                  className={styles.inputField}
                  value={group.note || ''}
                  onChange={(e) => updatePhotoGroupNote(group.id, e.target.value)}
                  style={{ width: '100%', padding: '9px 14px', fontSize: '0.92rem' }}
                />
                {photoGroups.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removePhotoGroup(group.id)}
                    title="Remove this Photo Section"
                    style={{
                      background: 'rgba(239, 68, 68, 0.08)',
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                      color: '#ef4444',
                      borderRadius: '50%',
                      width: '28px',
                      height: '28px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.15rem',
                      fontWeight: 600,
                      flexShrink: 0,
                      transition: 'all 0.15s ease',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(239, 68, 68, 0.18)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(239, 68, 68, 0.08)'; }}
                  >
                    ×
                  </button>
                )}
              </div>
            </div>

            {/* Complete Photos card for this group */}
            <div className={styles.card} style={{ margin: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
                <div>
                  <h2 className={styles.sectionHeading} style={{ margin: 0 }}>Photos</h2>
                  <p className={styles.subHeading} style={{ margin: '4px 0 0 0' }}>Upload photos and add a description for each picture. You can select multiple photos at once.</p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '8px 14px',
                      borderRadius: '8px',
                      background: 'rgba(201, 168, 76, 0.14)',
                      border: '1px solid rgba(201, 168, 76, 0.45)',
                      color: 'var(--primary-gold, #B8860B)',
                      fontSize: '0.84rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                    title="Select and upload multiple photos at once"
                  >
                    <span>📷 Upload Multiple Photos</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) => handleFile(group.id, null, e)}
                      style={{ display: 'none' }}
                    />
                  </label>
                  {/* Internal + button: adds another photo to this group */}
                  <button
                    type="button"
                    onClick={() => addPhotoToGroup(group.id)}
                    title="Add another Photo to this section"
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '50%',
                      background: 'var(--gradient-gold, linear-gradient(135deg,#C9A84C 0%,#E0C77D 100%))',
                      color: '#1a1a1a',
                      border: 'none',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      boxShadow: '0 2px 10px rgba(201,168,76,0.35)',
                      flexShrink: 0,
                      transition: 'transform 0.15s ease',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.08)')}
                    onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
                  >
                    <Plus size={22} strokeWidth={2.5} />
                  </button>
                </div>
              </div>

              {/* Photos upload rows for this group */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {(group.photos || []).map((photo, pIdx) => (
                  <div key={photo.id} style={{ display: 'flex', gap: '16px', alignItems: 'flex-start', background: 'var(--bg-primary)', border: '1px solid var(--border-color)', borderRadius: 'var(--border-radius)', padding: '16px' }}>
                    <div style={{ position: 'relative', width: '120px', height: '100px', flexShrink: 0, border: '2px dashed var(--border-color)', borderRadius: 'var(--border-radius)', overflow: 'hidden', cursor: 'pointer', background: 'var(--bg-secondary)' }}>
                      {photo.preview ? (
                        <img src={photo.preview} alt="preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-muted)', fontSize: '0.75rem', textAlign: 'center', padding: '8px' }}>
                          <span style={{ fontSize: '1.5rem', marginBottom: '4px' }}>📷</span>
                          <span>Click to upload</span>
                        </div>
                      )}
                      <input type="file" accept="image/*" multiple onChange={(e) => handleFile(group.id, photo.id, e)} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} />
                    </div>
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <label style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-primary)' }}>Photo {pIdx + 1}</label>
                      <textarea
                        value={photo.description || ''}
                        onChange={(e) => handleDesc(group.id, photo.id, e.target.value)}
                        placeholder="Enter description..."
                        rows="3"
                        style={{ width: '100%', padding: '10px 12px', background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 'var(--border-radius)', fontSize: '0.9rem', fontFamily: 'var(--font-body)', color: 'var(--text-primary)', outline: 'none', resize: 'vertical' }}
                      />
                      {(photo.latitude || photo.longitude) && (
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 }}>
                          GPS: {photo.latitude}N {photo.longitude}E
                          {photo.bearing_degrees ? ` · ${photo.bearing_degrees}° ${photo.bearing_direction}` : ''}
                          {photo.locality ? ` · ${photo.locality}` : ''}
                          {photo.region ? `, ${photo.region}` : ''}
                        </p>
                      )}
                    </div>
                    {group.photos.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removePhotoFromGroup(group.id, photo.id)}
                        title="Remove photo"
                        style={{ background: 'transparent', border: '1px solid var(--border-color)', color: 'var(--text-muted)', borderRadius: '50%', width: '28px', height: '28px', cursor: 'pointer', fontSize: '1rem', flexShrink: 0 }}
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })}

      {/* Button at the bottom to also add another Photo Section */}
      <button
        type="button"
        onClick={addPhotoGroup}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
          padding: '12px 20px',
          background: 'transparent',
          border: '2px dashed var(--accent-gold, #C9A84C)',
          color: 'var(--accent-gold, #C9A84C)',
          borderRadius: 'var(--border-radius)',
          cursor: 'pointer',
          fontWeight: 600,
          fontSize: '0.95rem',
          margin: '4px 0 10px 0',
          transition: 'all 0.2s ease',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(201, 168, 76, 0.08)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
      >
        <Plus size={18} strokeWidth={2.5} />
        Add Another Photo Graphs Section
      </button>
    </div>
  );
};

const PhotoUploadList = PhotoGroupSectionList;

/* Freehand drawing canvas with picture upload */
const DrawingCanvas = () => {
  const canvasRef = React.useRef(null);
  const fileInputRef = React.useRef(null);
  const [drawing, setDrawing] = React.useState(false);
  const [color, setColor] = React.useState('#C9A84C');
  const [size, setSize] = React.useState(3);
  const [hasImage, setHasImage] = React.useState(false);
  const lastPos = React.useRef(null);

  const getPos = (e, canvas) => {
    const rect = canvas.getBoundingClientRect();
    const src = e.touches ? e.touches[0] : e;
    return { x: src.clientX - rect.left, y: src.clientY - rect.top };
  };

  const startDraw = (e) => {
    e.preventDefault();
    setDrawing(true);
    lastPos.current = getPos(e, canvasRef.current);
  };

  const draw = (e) => {
    e.preventDefault();
    if (!drawing) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const pos = getPos(e, canvas);
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.moveTo(lastPos.current.x, lastPos.current.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    lastPos.current = pos;
  };

  const stopDraw = () => setDrawing(false);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    setHasImage(false);
  };

  const handlePictureUpload = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;

    Promise.all(
      files.map(
        (file) =>
          new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (event) => {
              const img = new Image();
              img.onload = () => resolve(img);
              img.onerror = () => resolve(null);
              img.src = event.target.result;
            };
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
          })
      )
    ).then((loadedImages) => {
      const imgs = loadedImages.filter(Boolean);
      const canvas = canvasRef.current;
      if (!canvas || !imgs.length) return;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const cols = imgs.length === 1 ? 1 : Math.ceil(Math.sqrt(imgs.length));
      const rows = Math.ceil(imgs.length / cols);
      const cellW = canvas.width / cols;
      const cellH = canvas.height / rows;
      const pad = imgs.length > 1 ? 6 : 0;

      imgs.forEach((img, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const availW = cellW - pad * 2;
        const availH = cellH - pad * 2;
        const ratio = Math.min(availW / img.width, availH / img.height);
        const drawW = img.width * ratio;
        const drawH = img.height * ratio;
        const x = col * cellW + (cellW - drawW) / 2;
        const y = row * cellH + (cellH - drawH) / 2;
        ctx.drawImage(img, x, y, drawW, drawH);
      });
      setHasImage(true);
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: '600' }}>Color:</label>
          <input type="color" value={color} onChange={e => setColor(e.target.value)} style={{ width: '36px', height: '28px', border: 'none', cursor: 'pointer', borderRadius: '4px', background: 'transparent' }} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: '600' }}>Size:</label>
          <input type="range" min="1" max="20" value={size} onChange={e => setSize(Number(e.target.value))} style={{ width: '80px' }} />
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{size}px</span>
        </div>
        <button
          type="button"
          onClick={clearCanvas}
          style={{ background: 'transparent', border: '1px solid var(--border-color)', color: 'var(--text-muted)', padding: '6px 14px', borderRadius: 'var(--border-radius)', cursor: 'pointer', fontSize: '0.85rem', fontFamily: 'var(--font-body)' }}
        >
          Clear
        </button>
        {/* Upload Picture button */}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            background: 'rgba(201, 168, 76, 0.15)',
            border: '1px solid rgba(201, 168, 76, 0.5)',
            color: 'var(--primary-gold, #C9A84C)',
            padding: '6px 14px',
            borderRadius: 'var(--border-radius)',
            cursor: 'pointer',
            fontSize: '0.85rem',
            fontWeight: '600',
            fontFamily: 'var(--font-body)',
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'rgba(201, 168, 76, 0.25)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'rgba(201, 168, 76, 0.15)';
          }}
          title="Upload one or multiple pictures to draw over or display on the canvas"
        >
          <Upload size={14} /> Upload Picture(s)
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          style={{ display: 'none' }}
          onChange={handlePictureUpload}
        />
        {hasImage && (
          <span style={{ fontSize: '0.78rem', color: '#16a34a', fontWeight: '600' }}>
            ✓ Picture loaded
          </span>
        )}
      </div>
      <canvas
        ref={canvasRef}
        width={800}
        height={300}
        onMouseDown={startDraw}
        onMouseMove={draw}
        onMouseUp={stopDraw}
        onMouseLeave={stopDraw}
        onTouchStart={startDraw}
        onTouchMove={draw}
        onTouchEnd={stopDraw}
        style={{ width: '100%', height: '300px', background: 'var(--bg-primary)', border: '1px solid var(--border-color)', borderRadius: 'var(--border-radius)', cursor: 'crosshair', touchAction: 'none', display: 'block' }}
      />
    </div>
  );
};

/* Signature field with draw pad and picture upload */
const SignatureField = ({ label, section = 'signatures', field }) => {
  const { formData, setFormData, updateField } = useFormContext();
  const existingVal = (section && field && formData?.[section]?.[field]) || '';
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const [mode, setMode] = useState(existingVal ? 'upload' : 'draw');
  const [signed, setSigned] = useState(Boolean(existingVal));
  const [imagePreview, setImagePreview] = useState(existingVal || '');
  const [isDragOver, setIsDragOver] = useState(false);
  const drawing = useRef(false);
  const lastPos = useRef(null);

  useEffect(() => {
    if (existingVal && existingVal !== imagePreview) {
      setImagePreview(existingVal);
      setSigned(true);
      setMode('upload');
    }
  }, [existingVal]);

  const getPos = (e, canvas) => {
    const rect = canvas.getBoundingClientRect();
    const src = e.touches ? e.touches[0] : e;
    return { x: src.clientX - rect.left, y: src.clientY - rect.top };
  };

  const start = (e) => {
    e.preventDefault();
    drawing.current = true;
    lastPos.current = getPos(e, canvasRef.current);
  };

  const move = (e) => {
    e.preventDefault();
    if (!drawing.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const pos = getPos(e, canvas);
    ctx.beginPath();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.moveTo(lastPos.current.x, lastPos.current.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    lastPos.current = pos;
    setSigned(true);
  };

  const stop = () => {
    if (drawing.current) {
      drawing.current = false;
      if (canvasRef.current && section && field) {
        const dataUrl = canvasRef.current.toDataURL('image/png');
        setImagePreview(dataUrl);
        updateField(section, field, dataUrl);
      }
    }
  };

  const clear = () => {
    if (canvasRef.current) {
      const canvas = canvasRef.current;
      canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    }
    setSigned(false);
    setImagePreview('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (section && field) {
      updateField(section, field, '');
    }
  };

  const handleFile = (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target.result;
      setImagePreview(dataUrl);
      setSigned(true);
      setMode('upload');
      if (section && field) {
        updateField(section, field, dataUrl);
      }
    };
    reader.readAsDataURL(file);
  };

  const onFileInputChange = (e) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFile(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  return (
    <div className={styles.inputStack}>
      <div className={styles.signatureHeader}>
        <label className={styles.label}>{label}</label>
        <div className={styles.signatureToggleGroup}>
          <button
            type="button"
            className={`${styles.signatureToggleBtn} ${mode === 'draw' ? styles.signatureToggleBtnActive : ''}`}
            onClick={() => setMode('draw')}
            title="Draw signature with pen"
          >
            <PenTool size={12} /> Draw
          </button>
          <button
            type="button"
            className={`${styles.signatureToggleBtn} ${mode === 'upload' ? styles.signatureToggleBtnActive : ''}`}
            onClick={() => setMode('upload')}
            title="Upload signature picture"
          >
            <Upload size={12} /> Upload Picture
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={onFileInputChange}
      />

      {mode === 'upload' ? (
        imagePreview ? (
          <div
            className={styles.signatureBox}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            style={{
              borderColor: isDragOver ? 'var(--primary-gold)' : undefined,
              backgroundColor: '#ffffff',
            }}
          >
            <img src={imagePreview} alt={label} className={styles.signatureImgPreview} />
          </div>
        ) : (
          <div
            className={`${styles.signatureDropzone} ${isDragOver ? styles.signatureDropzoneActive : ''}`}
            onClick={() => fileInputRef.current?.click()}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
          >
            <Upload size={20} style={{ color: 'var(--primary-gold)' }} />
            <p className={styles.signatureDropzoneText}>Click to upload picture or drag & drop</p>
            <p className={styles.signatureDropzoneSub}>PNG, JPG, JPEG, WEBP or SVG</p>
          </div>
        )
      ) : (
        <div
          className={styles.signatureBox}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          style={{
            borderColor: isDragOver ? 'var(--primary-gold)' : undefined,
            backgroundColor: '#ffffff',
          }}
        >
          <canvas
            ref={canvasRef}
            width={400}
            height={85}
            onMouseDown={start}
            onMouseMove={move}
            onMouseUp={stop}
            onMouseLeave={stop}
            onTouchStart={start}
            onTouchMove={move}
            onTouchEnd={stop}
            style={{ width: '100%', height: '85px', cursor: 'crosshair', display: 'block', touchAction: 'none' }}
          />
          {!signed && !imagePreview && (
            <div style={{ position: 'absolute', pointerEvents: 'none', fontSize: '0.8rem', color: '#94a3b8', padding: '4px 10px', top: '6px', left: '6px' }}>
              ✍️ Draw signature here...
            </div>
          )}
        </div>
      )}

      <div className={styles.signatureActions}>
        {(signed || imagePreview) && (
          <button type="button" onClick={clear} className={styles.signatureBtn} title="Clear signature">
            <RotateCcw size={12} /> Clear
          </button>
        )}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className={styles.signatureBtn}
          title="Upload signature picture"
        >
          <Upload size={12} /> {imagePreview && mode === 'upload' ? 'Change Picture' : 'Upload Picture'}
        </button>
      </div>
    </div>
  );
};

export default function PropertyValuesPage() {
  return (
    <Suspense fallback={<div style={{ padding: '40px', textAlign: 'center' }}>Loading...</div>}>
      <PropertyValues />
    </Suspense>
  );
}

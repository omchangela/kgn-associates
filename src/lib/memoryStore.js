// In-memory fallback store when local MongoDB is not yet running
// Allows testing and viewing the app without requiring an active mongod process

class MemoryStore {
  constructor() {
    this.users = [
      {
        id: 'user_admin_1',
        _id: 'user_admin_1',
        username: 'admin',
        email: 'kgn@admin.com',
        password: '$2b$10$cpoAOv3XBR399syI1Dw9UOjcfShR5y5H1zVvId9DO0GI0FvxchP9e',
        first_name: 'KGN',
        last_name: 'Admin',
        phone_number: '+91 98765 43210',
        role: 'admin',
        status: 'active',
      },
    ];

    this.valuations = [];
    this.assignments = [];
  }

  // Valuation methods
  getValuations(query = {}) {
    let result = [...this.valuations];
    if (query.search) {
      const q = query.search.toLowerCase();
      result = result.filter(r => 
        (r.report_number && r.report_number.toLowerCase().includes(q)) ||
        (r.institutionDetails?.applicant_name && r.institutionDetails.applicant_name.toLowerCase().includes(q)) ||
        (r.institutionDetails?.bank_name && r.institutionDetails.bank_name.toLowerCase().includes(q)) ||
        (r.propertyIdentification?.locality_name && r.propertyIdentification.locality_name.toLowerCase().includes(q))
      );
    }
    return result;
  }

  getValuationById(id) {
    return this.valuations.find(v => v.id === id || v._id === id);
  }

  createValuation(data) {
    const id = `val_${Date.now()}`;
    const newRecord = {
      id,
      _id: id,
      report_number: `KGN-${Date.now().toString().slice(-6)}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'draft',
      institutionDetails: {},
      propertyIdentification: {},
      scheduleDetails: {},
      infrastructureDetails: {},
      technicalDetails: {},
      landExtentValuations: [],
      structureValuations: [],
      amenityValuations: [],
      finalValuation: {},
      locationDetails: {},
      propertyCharacteristics: {},
      ndmaParameters: {},
      photos: [],
      ...data,
    };
    this.valuations.unshift(newRecord);
    return newRecord;
  }

  updateValuation(id, updates) {
    const index = this.valuations.findIndex(v => v.id === id || v._id === id);
    if (index === -1) return null;
    this.valuations[index] = {
      ...this.valuations[index],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    return this.valuations[index];
  }

  deleteValuation(id) {
    const index = this.valuations.findIndex(v => v.id === id || v._id === id);
    if (index === -1) return false;
    this.valuations.splice(index, 1);
    return true;
  }

  // User methods
  getUserByEmailOrUsername(identifier) {
    const idf = identifier.toLowerCase();
    return this.users.find(u => u.email.toLowerCase() === idf || u.username === identifier);
  }

  getUserById(id) {
    return this.users.find(u => u.id === id || u._id === id);
  }

  createUser(userData) {
    const id = `user_${Date.now()}`;
    const newUser = {
      id,
      _id: id,
      ...userData,
      createdAt: new Date().toISOString(),
    };
    this.users.push(newUser);
    return newUser;
  }

  getAllUsers() {
    return this.users.map(({ password, ...u }) => u);
  }

  updateUserStatus(id, status) {
    const user = this.users.find(u => u.id === id || u._id === id);
    if (!user) return false;
    user.status = status;
    return true;
  }

  updateUser(id, updates) {
    const user = this.users.find(u => u.id === id || u._id === id);
    if (!user) return null;
    Object.assign(user, updates);
    return user;
  }

  updateValuationStatus(id, status, allow_employee_edit) {
    const val = this.valuations.find(v => v.id === id || v._id === id);
    if (!val) return false;
    if (status !== undefined && status !== null) {
      val.status = status;
    }
    if (allow_employee_edit !== undefined) {
      val.allow_employee_edit = Boolean(allow_employee_edit);
    }
    val.updatedAt = new Date().toISOString();
    return true;
  }

  getAdminStats() {
    const totalEmployees = this.users.length;
    const activeEmployees = this.users.filter(u => u.status !== 'inactive').length;
    const inactiveEmployees = this.users.filter(u => u.status === 'inactive').length;

    const totalReports = this.valuations.length;
    const approvedReports = this.valuations.filter(v => v.status === 'approved' || v.status === 'completed').length;
    const rejectedReports = this.valuations.filter(v => v.status === 'rejected').length;
    const draftReports = this.valuations.filter(v => v.status === 'draft' || v.status === 'in_progress').length;

    const recentReports = [...this.valuations].reverse().slice(0, 8).map(v => {
      const inst = v.institutionDetails || v.institution_details || {};
      const fin = v.finalValuation || v.final_valuation || {};
      const creatorId = v.createdBy || v.created_by;
      const creator = creatorId ? this.users.find(u => u.id === creatorId || u._id === creatorId) : null;
      const creatorName = creator ? (`${creator.first_name || ''} ${creator.last_name || ''}`.trim() || creator.username) : '';
      return {
        id: v.id || v._id,
        report_number: v.report_number,
        status: v.status || 'completed',
        applicant_name: inst.applicant_name || 'Client',
        bank_name: inst.bank_name || 'Bank',
        locality_name: v.propertyIdentification?.locality_name || 'Location',
        final_market_value: v.valuationSummary?.final_market_value || 12500000,
        updated_at: v.updatedAt || v.createdAt || new Date().toISOString(),
        employee_name: inst.site_engineer_name || fin.valuer_name || inst.vendor_engineer_institution_name || creatorName || '',
      };
    });

    const recentEmployees = [...this.users].reverse().slice(0, 8).map(u => ({
      id: u.id || u._id,
      username: u.username,
      email: u.email,
      first_name: u.first_name || '',
      last_name: u.last_name || '',
      phone_number: u.phone_number || '',
      role: u.role || 'valuer',
      status: u.status || 'active',
      created_at: u.createdAt || u.created_at || new Date().toISOString(),
    }));

    return {
      totalEmployees,
      activeEmployees,
      inactiveEmployees,
      totalReports,
      approvedReports,
      rejectedReports,
      draftReports,
      recentReports,
      recentEmployees,
    };
  }

  // Case Allotments (in-memory fallback)
  getAssignments({ employeeId = '' } = {}) {
    this.assignments = this.assignments || [];
    let list = [...this.assignments].reverse();
    if (employeeId) {
      list = list.filter((a) => a.employee_id === employeeId);
    }
    return list;
  }

  createAssignment(data) {
    this.assignments = this.assignments || [];
    const item = {
      id: data.id || `assign_${Date.now()}`,
      status: 'assigned',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      ...data,
    };
    this.assignments.push(item);
    return item;
  }

  updateAssignmentStatus(id, status, extra = {}) {
    this.assignments = this.assignments || [];
    const item = this.assignments.find((a) => a.id === id);
    if (!item) return false;
    item.status = status;
    if (extra.action_note !== undefined) item.action_note = extra.action_note;
    if (extra.accepted_at !== undefined) item.accepted_at = extra.accepted_at;
    if (extra.hold_started_at !== undefined) item.hold_started_at = extra.hold_started_at;
    if (extra.hold_until !== undefined) item.hold_until = extra.hold_until;
    item.updated_at = new Date().toISOString();
    return true;
  }

  updateAssignment(id, data) {
    this.assignments = this.assignments || [];
    const item = this.assignments.find((a) => a.id === id);
    if (!item) return false;
    const allowed = [
      'employee_id',
      'employee_name',
      'kgn_case_id',
      'case_id',
      'applicant_name',
      'contact_number',
      'bank_name',
      'branch_name',
      'property_address',
      'notes',
      'pdf_name',
      'pdf_url',
      'attachments',
    ];
    for (const key of allowed) {
      if (data[key] !== undefined) item[key] = data[key];
    }
    item.updated_at = new Date().toISOString();
    return true;
  }

  deleteAssignment(id) {
    this.assignments = this.assignments || [];
    this.assignments = this.assignments.filter((a) => a.id !== id);
    return true;
  }
}

// Global singleton
let memoryStore = global.memoryStore;
if (!memoryStore) {
  memoryStore = global.memoryStore = new MemoryStore();
}

export default memoryStore;

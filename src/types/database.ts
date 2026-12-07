export type Department =
  | 'yuscoop'
  | 'real_estate'
  | 'executive'
  | 'hr'
  | 'payments'
  | 'it';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  department: Department;
  role?: string | null;
  phone?: string | null;
  staff_id?: string | null;
  employee_id?: string | null;
  created_at?: string;
}

export interface Circle {
  id: string;
  name: string;
  description?: string | null;
  contribution_amount: number;
  target_amount: number;
  cycle_frequency: 'weekly' | 'biweekly' | 'monthly' | string;
  max_members: number;
  status: 'active' | 'completed' | 'paused';
  created_at?: string;
  // Computed fields in UI
  member_count?: number;
  contributed?: number;
}

export interface CircleMember {
  id: string;
  circle_id: string;
  full_name: string;
  phone?: string | null;
  email?: string | null;
  gender?: string | null;
  address?: string | null;
  next_of_kin_name?: string | null;
  next_of_kin_phone?: string | null;
  next_of_kin_relationship?: string | null;
  position?: number | null;
  status?: string;
  created_at?: string;
  circle?: Circle | null;
}

export interface Contribution {
  id: string;
  circle_id: string;
  member_id: string;
  amount: number;
  contribution_date: string;
  status: 'pending' | 'completed' | 'missed';
  notes?: string | null;
  created_at?: string;
  member?: CircleMember | null;
  circle?: Circle | null;
}

export interface Payout {
  id: string;
  circle_id: string;
  member_id: string;
  amount: number;
  payout_date: string;
  status: 'pending' | 'completed';
  confirmed?: boolean;
  confirmed_at?: string | null;
  receipt_number?: string | null;
  created_at?: string;
  member?: CircleMember | null;
  circle?: Circle | null;
}

export interface SavingsAccount {
  id: string;
  member_name: string;
  customer_id?: string | null;
  account_number: string;
  balance: number;
  savings_type: 'flexible' | 'fixed' | 'target';
  status?: string;
  created_at?: string;
}

export interface Loan {
  id: string;
  loan_number?: string | null;
  member_name: string;
  savings_id?: string | null;
  amount: number;
  interest_rate: number;
  interest_type?: 'flat' | 'reducing' | string;
  term_months: number;
  repayment_frequency?: 'monthly' | 'weekly' | string;
  interest_amount?: number;
  total_repayment?: number;
  installment_amount?: number;
  number_installments?: number;
  amount_repaid: number;
  loan_start_date?: string | null;
  first_repayment_date?: string | null;
  end_date?: string | null;
  next_payment_date?: string | null;
  disbursement_date?: string | null;
  status: 'pending' | 'approved' | 'disbursed' | 'completed' | 'repaid' | 'defaulted' | 'rejected';
  created_at?: string;
}

export interface LoanRepaymentSchedule {
  id: string;
  loan_id: string;
  installment_number: number;
  due_date: string;
  expected_amount: number;
  principal?: number;
  interest?: number;
  amount_paid: number;
  remaining_amount: number;
  status: 'pending' | 'partial' | 'paid' | 'overdue';
}

export interface CoopTransaction {
  id: string;
  transaction_type: 'deposit' | 'withdrawal' | 'loan_disbursement' | 'loan_repayment';
  amount: number;
  member_name: string;
  description?: string | null;
  transaction_date: string;
  status: 'completed' | 'pending' | 'failed';
  reference_number?: string | null;
  savings_id?: string | null;
  loan_id?: string | null;
  payment_method?: string | null;
  created_at?: string;
}

export interface Estate {
  id: string;
  name: string;
  location: string;
  description?: string | null;
  total_plots: number;
  status: 'active' | 'inactive' | 'sold_out';
  created_at?: string;
  plot_count?: number;
  sold_count?: number;
}

export interface Plot {
  id: string;
  estate_id: string;
  plot_number: string;
  size_sqm: number;
  price: number;
  status: 'available' | 'pending' | 'in_progress' | 'sold' | 'reserved' | 'revoked';
  owner_name?: string | null;
  created_at?: string;
  estate?: Estate | null;
}

export interface Customer {
  id: string;
  name?: string | null;
  title?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  gender?: string | null;
  phone: string;
  email?: string | null;
  address?: string | null;
  id_type?: string | null;
  id_number?: string | null;
  account_name?: string | null;
  bank_name?: string | null;
  account_number?: string | null;
  witness_name?: string | null;
  witness_relationship?: string | null;
  witness_address?: string | null;
  witness_phone?: string | null;
  created_at?: string;
}

export interface SiteInspection {
  id: string;
  estate_id: string;
  inspector_name: string;
  inspection_date: string;
  status: 'scheduled' | 'completed' | 'cancelled';
  notes?: string | null;
  created_at?: string;
  estate?: Estate | null;
}

export interface Sale {
  id: string;
  plot_id: string;
  customer_id: string;
  amount: number;
  discount: number;
  payment_method: string;
  sale_date: string;
  status?: string;
  created_at?: string;
  plot?: Plot | null;
  customer?: Customer | null;
}

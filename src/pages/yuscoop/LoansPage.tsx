import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Landmark, Plus, Receipt } from 'lucide-react';
import {
  Button,
  Card,
  CardContent,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  SelectField,
  SkeletonRows,
  StatusText,
  useToast,
} from '../../components/ui/Primitives';
import { formatDate, formatNaira, toISODate } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type { Loan, SavingsAccount } from '../../types/database';

export function LoansPage({ onNavigate }: { onNavigate: (route: string) => void }) {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [savings, setSavings] = useState<SavingsAccount[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    member_name: '',
    savings_id: '',
    amount: '',
    interest_rate: '10',
    interest_type: 'flat',
    term_months: '12',
    repayment_frequency: 'monthly',
    loan_start_date: toISODate(),
    first_repayment_date: toISODate(new Date(Date.now() + 30 * 86400000)),
  });

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: lData }, { data: sData }] = await Promise.all([
      supabase.from('loans').select('*').order('created_at', { ascending: false }),
      supabase.from('savings').select('*').order('member_name'),
    ]);
    setLoans((lData as Loan[]) || []);
    setSavings((sData as SavingsAccount[]) || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const calc = useMemo(() => {
    const principal = Number(form.amount) || 0;
    const rate = Number(form.interest_rate) || 0;
    const months = Math.max(1, Number(form.term_months) || 1);
    const installments = form.repayment_frequency === 'weekly' ? months * 4 : months;
    const interest =
      form.interest_type === 'reducing'
        ? Math.round(principal * (rate / 100) * ((months + 1) / (2 * 12)))
        : Math.round(principal * (rate / 100));
    const total = principal + interest;
    const installmentAmount = installments > 0 ? Math.round(total / installments) : total;
    return { principal, interest, total, installments, installmentAmount };
  }, [form]);

  const handleSavingsLink = (savingsId: string) => {
    const acc = savings.find((s) => s.id === savingsId);
    setForm((prev) => ({
      ...prev,
      savings_id: savingsId,
      member_name: acc ? acc.member_name : prev.member_name,
    }));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const loanNumber = `LN-${Date.now().toString().slice(-6)}`;
    const start = form.loan_start_date || toISODate();
    const firstDue = form.first_repayment_date || start;
    const endDt = new Date(`${start}T12:00:00`);
    endDt.setMonth(endDt.getMonth() + (Number(form.term_months) || 12));

    const { data: insertedLoan, error } = await supabase
      .from('loans')
      .insert({
        loan_number: loanNumber,
        member_name: form.member_name.trim(),
        savings_id: form.savings_id || null,
        amount: calc.principal,
        interest_rate: Number(form.interest_rate) || 0,
        interest_type: form.interest_type,
        term_months: Number(form.term_months) || 12,
        repayment_frequency: form.repayment_frequency,
        interest_amount: calc.interest,
        total_repayment: calc.total,
        installment_amount: calc.installmentAmount,
        number_installments: calc.installments,
        amount_repaid: 0,
        loan_start_date: start,
        first_repayment_date: firstDue,
        end_date: endDt.toISOString().slice(0, 10),
        next_payment_date: firstDue,
        status: 'disbursed',
        disbursement_date: start,
      })
      .select('*')
      .single();

    if (error) {
      setSaving(false);
      toast.error(error.message);
      return;
    }

    const loanRow = insertedLoan as Loan;

    // Log loan disbursement transaction
    await supabase.from('coop_transactions').insert({
      transaction_type: 'loan_disbursement',
      amount: calc.principal,
      member_name: form.member_name.trim(),
      description: `Loan disbursement ${loanNumber}`,
      transaction_date: start,
      status: 'completed',
      reference_number: loanNumber,
      savings_id: form.savings_id || null,
      loan_id: loanRow.id,
    });

    // Generate repayment schedule installments
    const scheduleRows = Array.from({ length: calc.installments }).map((_, idx) => {
      const due = new Date(`${firstDue}T12:00:00`);
      if (form.repayment_frequency === 'weekly') {
        due.setDate(due.getDate() + idx * 7);
      } else {
        due.setMonth(due.getMonth() + idx);
      }
      return {
        loan_id: loanRow.id,
        installment_number: idx + 1,
        due_date: due.toISOString().slice(0, 10),
        expected_amount: calc.installmentAmount,
        principal: Math.round(calc.principal / calc.installments),
        interest: Math.round(calc.interest / calc.installments),
        amount_paid: 0,
        remaining_amount: calc.installmentAmount,
        status: 'pending',
      };
    });

    if (scheduleRows.length > 0) {
      await supabase.from('loan_repayment_schedule').insert(scheduleRows);
    }

    setSaving(false);
    toast.success(`Loan ${loanNumber} disbursed with ${calc.installments} installments.`);
    setModalOpen(false);
    load();
  };

  const updateLoanStatus = async (loan: Loan, nextStatus: Loan['status']) => {
    const isDisbursing = nextStatus === 'disbursed' && !loan.disbursement_date;
    const { error } = await supabase
      .from('loans')
      .update({
        status: nextStatus,
        disbursement_date: isDisbursing
          ? loan.loan_start_date || toISODate()
          : loan.disbursement_date,
      })
      .eq('id', loan.id);

    if (error) {
      toast.error(error.message);
      return;
    }

    if (isDisbursing) {
      await supabase.from('coop_transactions').insert({
        transaction_type: 'loan_disbursement',
        amount: Number(loan.amount),
        member_name: loan.member_name,
        description: `Loan disbursement ${loan.loan_number || ''}`.trim(),
        transaction_date: loan.loan_start_date || toISODate(),
        status: 'completed',
        reference_number: loan.loan_number || `LN-${Date.now().toString().slice(-6)}`,
        savings_id: loan.savings_id || null,
        loan_id: loan.id,
      });
    }

    toast.success(`Loan status updated to ${nextStatus}.`);
    load();
  };

  const filtered = loans.filter((l) => {
    const sOk = statusFilter === 'all' || l.status === statusFilter;
    const qOk =
      l.member_name.toLowerCase().includes(search.toLowerCase()) ||
      (l.loan_number || '').toLowerCase().includes(search.toLowerCase());
    return sOk && qOk;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Loans</h1>
          <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
            Issue co-operative loans, calculate repayment schedules, and track disbursements.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Create New Loan
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Input
          placeholder="Search borrower or loan number..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="sm:max-w-xs"
        />
        <SelectField
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="sm:w-44"
        >
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="disbursed">Disbursed</option>
          <option value="completed">Completed</option>
          <option value="defaulted">Defaulted</option>
        </SelectField>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-5">
              <SkeletonRows rows={5} />
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={Landmark}
                title="No loans found."
                description="Create a co-operative loan with automatic repayment installments."
                action={<Button onClick={() => setModalOpen(true)}>Create First Loan</Button>}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[hsl(var(--border))] text-left text-xs text-[hsl(var(--muted-foreground))]">
                    <th className="px-4 py-3 font-medium">Loan #</th>
                    <th className="px-4 py-3 font-medium">Member</th>
                    <th className="px-4 py-3 text-right font-medium">Principal</th>
                    <th className="px-4 py-3 text-right font-medium">Total Repayable</th>
                    <th className="px-4 py-3 text-right font-medium">Repaid</th>
                    <th className="px-4 py-3 text-right font-medium">Outstanding</th>
                    <th className="px-4 py-3 font-medium">Next Due</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[hsl(var(--border))]">
                  {filtered.map((loan) => {
                    const total = Number(loan.total_repayment || loan.amount || 0);
                    const repaid = Number(loan.amount_repaid || 0);
                    const outstanding = Math.max(0, total - repaid);
                    return (
                      <tr key={loan.id} className="hover:bg-[hsl(var(--muted)/0.45)]">
                        <td className="px-4 py-3 font-mono-num text-xs text-[hsl(var(--muted-foreground))]">
                          {loan.loan_number || '—'}
                        </td>
                        <td className="px-4 py-3 font-medium">{loan.member_name}</td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {formatNaira(loan.amount)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {formatNaira(total)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-[hsl(var(--success))]">
                          {formatNaira(repaid)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums">
                          {formatNaira(outstanding)}
                        </td>
                        <td className="px-4 py-3 text-[hsl(var(--muted-foreground))] tabular-nums">
                          {formatDate(loan.next_payment_date)}
                        </td>
                        <td className="px-4 py-3">
                          <StatusText status={loan.status} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {loan.status === 'pending' && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => updateLoanStatus(loan, 'disbursed')}
                              >
                                <Check className="h-3.5 w-3.5" />
                                Disburse
                              </Button>
                            )}
                            {outstanding > 0 && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => onNavigate('/yuscoop/repayments')}
                              >
                                <Receipt className="h-3.5 w-3.5" />
                                Repay
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create New Loan"
        description="Configure loan terms and preview calculated repayment schedule."
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel>Member Savings Account</FieldLabel>
              <SelectField
                value={form.savings_id}
                onChange={(e) => handleSavingsLink(e.target.value)}
              >
                <option value="">No linked account</option>
                {savings.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.member_name} ({s.account_number})
                  </option>
                ))}
              </SelectField>
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Member Name</FieldLabel>
              <Input
                required
                value={form.member_name}
                onChange={(e) => setForm({ ...form, member_name: e.target.value })}
                placeholder="Borrower full name"
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Loan Amount (NGN)</FieldLabel>
              <Input
                type="number"
                required
                min={1}
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Interest Rate (%)</FieldLabel>
              <Input
                type="number"
                required
                min={0}
                step="0.1"
                value={form.interest_rate}
                onChange={(e) => setForm({ ...form, interest_rate: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Interest Type</FieldLabel>
              <SelectField
                value={form.interest_type}
                onChange={(e) => setForm({ ...form, interest_type: e.target.value })}
              >
                <option value="flat">Flat interest</option>
                <option value="reducing">Reducing balance</option>
              </SelectField>
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Term (Months)</FieldLabel>
              <Input
                type="number"
                required
                min={1}
                value={form.term_months}
                onChange={(e) => setForm({ ...form, term_months: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Repayment Frequency</FieldLabel>
              <SelectField
                value={form.repayment_frequency}
                onChange={(e) => setForm({ ...form, repayment_frequency: e.target.value })}
              >
                <option value="monthly">Monthly</option>
                <option value="weekly">Weekly</option>
              </SelectField>
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Loan Start Date</FieldLabel>
              <Input
                type="date"
                required
                value={form.loan_start_date}
                onChange={(e) => setForm({ ...form, loan_start_date: e.target.value })}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <FieldLabel>First Repayment Date</FieldLabel>
              <Input
                type="date"
                required
                value={form.first_repayment_date}
                onChange={(e) => setForm({ ...form, first_repayment_date: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--muted)/0.45)] p-3 text-xs">
            <div>
              <p className="text-[hsl(var(--muted-foreground))]">Interest</p>
              <p className="mt-0.5 font-semibold tabular-nums">{formatNaira(calc.interest)}</p>
            </div>
            <div>
              <p className="text-[hsl(var(--muted-foreground))]">Total Repayable</p>
              <p className="mt-0.5 font-semibold tabular-nums">{formatNaira(calc.total)}</p>
            </div>
            <div>
              <p className="text-[hsl(var(--muted-foreground))]">
                Per Installment ({calc.installments}x)
              </p>
              <p className="mt-0.5 font-semibold tabular-nums">
                {formatNaira(calc.installmentAmount)}
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Disbursing...' : 'Disburse Loan'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

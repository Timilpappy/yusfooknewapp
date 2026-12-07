import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeftRight, Download, Plus } from 'lucide-react';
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
import { exportToCsv, formatDate, formatNaira, toISODate } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type { CoopTransaction, SavingsAccount } from '../../types/database';

const TYPE_LABELS: Record<string, string> = {
  deposit: 'Deposit',
  withdrawal: 'Withdrawal',
  loan_disbursement: 'Loan Disbursement',
  loan_repayment: 'Loan Repayment',
};

export function TransactionsPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState<CoopTransaction[]>([]);
  const [savings, setSavings] = useState<SavingsAccount[]>([]);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    transaction_type: 'deposit',
    savings_id: '',
    member_name: '',
    amount: '',
    transaction_date: toISODate(),
    status: 'completed',
    description: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: tData }, { data: sData }] = await Promise.all([
      supabase
        .from('coop_transactions')
        .select('*')
        .order('transaction_date', { ascending: false }),
      supabase.from('savings').select('id, member_name, account_number, balance').order('member_name'),
    ]);
    setTransactions((tData as CoopTransaction[]) || []);
    setSavings((sData as SavingsAccount[]) || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAccountLink = (id: string) => {
    const acc = savings.find((s) => s.id === id);
    setForm((prev) => ({
      ...prev,
      savings_id: id,
      member_name: acc ? acc.member_name : prev.member_name,
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(form.amount) || 0;
    if (amt <= 0) {
      toast.error('Enter a valid amount.');
      return;
    }
    setSaving(true);

    if (form.savings_id && form.status === 'completed') {
      const acc = savings.find((s) => s.id === form.savings_id);
      if (acc) {
        const delta =
          form.transaction_type === 'deposit'
            ? amt
            : form.transaction_type === 'withdrawal'
            ? -amt
            : 0;
        if (delta !== 0) {
          const nextBal = Number(acc.balance) + delta;
          if (nextBal < 0) {
            setSaving(false);
            toast.error('Insufficient savings balance for withdrawal.');
            return;
          }
          await supabase.from('savings').update({ balance: nextBal }).eq('id', acc.id);
        }
      }
    }

    const { error } = await supabase.from('coop_transactions').insert({
      transaction_type: form.transaction_type,
      amount: amt,
      member_name: form.member_name.trim(),
      description: form.description.trim() || null,
      transaction_date: form.transaction_date,
      status: form.status,
      reference_number: `TX-${Date.now().toString().slice(-6)}`,
      savings_id: form.savings_id || null,
    });

    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Transaction recorded.');
    setModalOpen(false);
    load();
  };

  const filtered = transactions.filter((t) => {
    const tOk = typeFilter === 'all' || t.transaction_type === typeFilter;
    const qOk =
      t.member_name.toLowerCase().includes(search.toLowerCase()) ||
      (t.reference_number || '').toLowerCase().includes(search.toLowerCase()) ||
      (t.description || '').toLowerCase().includes(search.toLowerCase());
    return tOk && qOk;
  });

  const handleExport = () => {
    exportToCsv(
      `yuscoop-transactions-${toISODate()}.csv`,
      ['Reference', 'Date', 'Member', 'Type', 'Amount (NGN)', 'Status', 'Description'],
      filtered.map((t) => [
        t.reference_number || '',
        t.transaction_date,
        t.member_name,
        TYPE_LABELS[t.transaction_type] || t.transaction_type,
        t.amount,
        t.status,
        t.description || '',
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Yuscoop Transactions</h1>
          <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
            Complete co-operative financial ledger across savings, loans, and repayments.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handleExport} disabled={filtered.length === 0}>
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            New Transaction
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Input
          placeholder="Search member, reference or note..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="sm:max-w-xs"
        />
        <SelectField
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="sm:w-48"
        >
          <option value="all">All Types</option>
          <option value="deposit">Deposit</option>
          <option value="withdrawal">Withdrawal</option>
          <option value="loan_disbursement">Loan Disbursement</option>
          <option value="loan_repayment">Loan Repayment</option>
        </SelectField>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-5">
              <SkeletonRows rows={6} />
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={ArrowLeftRight}
                title="No transactions found"
                description="Deposits, withdrawals, loan disbursements, and repayments appear here."
                action={<Button onClick={() => setModalOpen(true)}>Record Transaction</Button>}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[hsl(var(--border))] text-left text-xs text-[hsl(var(--muted-foreground))]">
                    <th className="px-4 py-3 font-medium">Reference</th>
                    <th className="px-4 py-3 font-medium">Member</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Description</th>
                    <th className="px-4 py-3 text-right font-medium">Amount</th>
                    <th className="px-4 py-3 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[hsl(var(--border))]">
                  {filtered.map((tx) => (
                    <tr key={tx.id} className="hover:bg-[hsl(var(--muted)/0.45)]">
                      <td className="px-4 py-3 font-mono-num text-xs text-[hsl(var(--muted-foreground))]">
                        {tx.reference_number || '—'}
                      </td>
                      <td className="px-4 py-3 font-medium">{tx.member_name}</td>
                      <td className="px-4 py-3 text-[hsl(var(--muted-foreground))]">
                        {TYPE_LABELS[tx.transaction_type] || tx.transaction_type}
                      </td>
                      <td className="px-4 py-3 text-[hsl(var(--muted-foreground))] tabular-nums">
                        {formatDate(tx.transaction_date)}
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 text-xs text-[hsl(var(--muted-foreground))]">
                        {tx.description || '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {formatNaira(tx.amount)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <StatusText status={tx.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Transaction"
        description="Log a deposit, withdrawal, or loan ledger entry."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel>Transaction Type</FieldLabel>
              <SelectField
                value={form.transaction_type}
                onChange={(e) => setForm({ ...form, transaction_type: e.target.value })}
              >
                <option value="deposit">Deposit</option>
                <option value="withdrawal">Withdrawal</option>
                <option value="loan_disbursement">Loan Disbursement</option>
                <option value="loan_repayment">Loan Repayment</option>
              </SelectField>
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Linked Savings Account</FieldLabel>
              <SelectField
                value={form.savings_id}
                onChange={(e) => handleAccountLink(e.target.value)}
              >
                <option value="">Unlinked / Manual</option>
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
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Amount (NGN)</FieldLabel>
              <Input
                type="number"
                required
                min={1}
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Date</FieldLabel>
              <Input
                type="date"
                required
                value={form.transaction_date}
                onChange={(e) => setForm({ ...form, transaction_date: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Status</FieldLabel>
              <SelectField
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="completed">Completed</option>
                <option value="pending">Pending</option>
              </SelectField>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <FieldLabel>Description</FieldLabel>
              <Input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Optional note"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Transaction'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

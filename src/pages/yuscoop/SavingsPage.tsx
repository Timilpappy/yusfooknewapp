import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Pencil,
  PiggyBank,
  Plus,
  RotateCcw,
  Target,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  SelectField,
  SkeletonRows,
  useToast,
} from '../../components/ui/Primitives';
import { formatNaira, formatNumber, toISODate } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type { Circle, Customer, SavingsAccount } from '../../types/database';

const GOAL_STORAGE_KEY = 'yuscoop_collective_savings_goal';

const TYPE_META: Record<string, { label: string; color: string }> = {
  flexible: { label: 'Flexible', color: 'hsl(var(--chart-1))' },
  fixed: { label: 'Fixed', color: 'hsl(var(--chart-2))' },
  target: { label: 'Target', color: 'hsl(var(--chart-4))' },
};

export function SavingsPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState<SavingsAccount[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [circleTargetTotal, setCircleTargetTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  const [customGoal, setCustomGoal] = useState<number | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(GOAL_STORAGE_KEY);
    const parsed = raw ? Number(raw) : NaN;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  });
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [goalInput, setGoalInput] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [txTarget, setTxTarget] = useState<{ account: SavingsAccount; mode: 'deposit' | 'withdrawal' } | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    member_name: '',
    customer_id: '',
    account_number: '',
    balance: '',
    savings_type: 'flexible',
  });

  const [txAmount, setTxAmount] = useState('');
  const [txNotes, setTxNotes] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: sData }, { data: cData }, { data: circlesData }] = await Promise.all([
      supabase.from('savings').select('*').order('created_at', { ascending: false }),
      supabase.from('customers').select('id, name, first_name, last_name, phone').order('name'),
      supabase.from('circles').select('id, target_amount, status'),
    ]);
    setAccounts((sData as SavingsAccount[]) || []);
    setCustomers((cData as Customer[]) || []);
    const activeTargets = ((circlesData as Pick<Circle, 'id' | 'target_amount' | 'status'>[]) || [])
      .filter((c) => c.status !== 'paused')
      .reduce((sum, c) => sum + Number(c.target_amount || 0), 0);
    setCircleTargetTotal(activeTargets);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    const autoNum = `YSC-${Math.floor(100000 + Math.random() * 900000)}`;
    setForm({
      member_name: '',
      customer_id: '',
      account_number: autoNum,
      balance: '0',
      savings_type: 'flexible',
    });
    setCreateOpen(true);
  };

  const handleCustomerLink = (custId: string) => {
    const c = customers.find((x) => x.id === custId);
    const displayName = c ? c.name || `${c.first_name || ''} ${c.last_name || ''}`.trim() : '';
    setForm((prev) => ({
      ...prev,
      customer_id: custId,
      member_name: displayName || prev.member_name,
    }));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const initialBal = Number(form.balance) || 0;
    const { data, error } = await supabase
      .from('savings')
      .insert({
        member_name: form.member_name.trim(),
        customer_id: form.customer_id || null,
        account_number: form.account_number.trim(),
        balance: initialBal,
        savings_type: form.savings_type,
      })
      .select('*')
      .single();

    if (error) {
      setSaving(false);
      toast.error(error.message);
      return;
    }

    if (initialBal > 0 && data) {
      await supabase.from('coop_transactions').insert({
        transaction_type: 'deposit',
        amount: initialBal,
        member_name: form.member_name.trim(),
        description: `Opening deposit (${form.account_number.trim()})`,
        transaction_date: toISODate(),
        status: 'completed',
        reference_number: `DEP-${Date.now().toString().slice(-6)}`,
        savings_id: (data as SavingsAccount).id,
      });
    }

    setSaving(false);
    toast.success('Savings account opened.');
    setCreateOpen(false);
    load();
  };

  const handleQuickTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txTarget) return;
    const amt = Number(txAmount) || 0;
    if (amt <= 0) {
      toast.error('Enter a valid amount.');
      return;
    }
    if (txTarget.mode === 'withdrawal' && amt > Number(txTarget.account.balance)) {
      toast.error('Insufficient savings balance.');
      return;
    }

    setSaving(true);
    const nextBalance =
      txTarget.mode === 'deposit'
        ? Number(txTarget.account.balance) + amt
        : Number(txTarget.account.balance) - amt;

    const { error: upErr } = await supabase
      .from('savings')
      .update({ balance: nextBalance })
      .eq('id', txTarget.account.id);

    if (upErr) {
      setSaving(false);
      toast.error(upErr.message);
      return;
    }

    await supabase.from('coop_transactions').insert({
      transaction_type: txTarget.mode,
      amount: amt,
      member_name: txTarget.account.member_name,
      description:
        txNotes.trim() ||
        `${txTarget.mode === 'deposit' ? 'Savings deposit' : 'Savings withdrawal'} (${txTarget.account.account_number})`,
      transaction_date: toISODate(),
      status: 'completed',
      reference_number: `${txTarget.mode === 'deposit' ? 'DEP' : 'WDR'}-${Date.now()
        .toString()
        .slice(-6)}`,
      savings_id: txTarget.account.id,
    });

    setSaving(false);
    toast.success(
      `${txTarget.mode === 'deposit' ? 'Deposit' : 'Withdrawal'} of ${formatNaira(amt)} recorded.`
    );
    setTxTarget(null);
    setTxAmount('');
    setTxNotes('');
    load();
  };

  const totalSavings = useMemo(
    () => accounts.reduce((sum, a) => sum + Number(a.balance || 0), 0),
    [accounts]
  );

  const collectiveGoal = useMemo(() => {
    if (customGoal && customGoal > 0) return customGoal;
    if (circleTargetTotal > 0) return circleTargetTotal;
    return Math.max(1_000_000, Math.ceil((totalSavings * 1.25) / 100_000) * 100_000);
  }, [customGoal, circleTargetTotal, totalSavings]);

  const progressPct = useMemo(() => {
    if (collectiveGoal <= 0) return 0;
    return Math.min(100, Math.round((totalSavings / collectiveGoal) * 100));
  }, [totalSavings, collectiveGoal]);

  const remainingToGoal = Math.max(0, collectiveGoal - totalSavings);
  const surplusAboveGoal = Math.max(0, totalSavings - collectiveGoal);

  const typeBreakdown = useMemo(() => {
    return (['flexible', 'fixed', 'target'] as const).map((type) => {
      const sum = accounts
        .filter((a) => a.savings_type === type)
        .reduce((acc, a) => acc + Number(a.balance || 0), 0);
      const count = accounts.filter((a) => a.savings_type === type).length;
      const pctOfGoal = collectiveGoal > 0 ? Math.min(100, (sum / collectiveGoal) * 100) : 0;
      return {
        type,
        label: TYPE_META[type].label,
        color: TYPE_META[type].color,
        amount: sum,
        count,
        pctOfGoal,
      };
    });
  }, [accounts, collectiveGoal]);

  const goalChartData = useMemo(
    () => [
      {
        name: 'Current Savings',
        amount: totalSavings,
        fill: 'hsl(var(--primary))',
      },
      {
        name: 'Remaining to Goal',
        amount: remainingToGoal,
        fill: 'hsl(var(--muted))',
      },
      {
        name: 'Collective Goal',
        amount: collectiveGoal,
        fill: 'hsl(var(--chart-2))',
      },
    ],
    [totalSavings, remainingToGoal, collectiveGoal]
  );

  const saveCustomGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(goalInput);
    if (!Number.isFinite(val) || val <= 0) {
      toast.error('Please enter a goal greater than zero.');
      return;
    }
    setCustomGoal(val);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(GOAL_STORAGE_KEY, String(val));
    }
    toast.success(`Collective savings goal updated to ${formatNaira(val)}.`);
    setGoalModalOpen(false);
  };

  const resetGoalToDefault = () => {
    setCustomGoal(null);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(GOAL_STORAGE_KEY);
    }
    toast.info('Collective savings goal reset to circle benchmark.');
    setGoalModalOpen(false);
  };

  const filtered = accounts.filter((a) => {
    const mSearch =
      a.member_name.toLowerCase().includes(search.toLowerCase()) ||
      a.account_number.toLowerCase().includes(search.toLowerCase());
    const mType = typeFilter === 'all' || a.savings_type === typeFilter;
    return mSearch && mType;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Savings</h1>
          <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
            Manage member savings accounts, balances, deposits, and withdrawals.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          New Savings Account
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[hsl(var(--muted-foreground))]">Total Savings</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{formatNaira(totalSavings)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[hsl(var(--muted-foreground))]">Active Accounts</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{accounts.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[hsl(var(--muted-foreground))]">Average Balance</p>
            <p className="mt-1 text-xl font-bold tabular-nums">
              {formatNaira(accounts.length ? totalSavings / accounts.length : 0)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Collective Savings Goal Progress & Chart */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-start justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Target className="h-4 w-4 text-[hsl(var(--primary))]" />
                Collective Member Savings Goal
              </CardTitle>
              <CardDescription>
                {customGoal
                  ? 'Custom collective savings target across all members'
                  : circleTargetTotal > 0
                  ? 'Benchmarked against combined active circle target pools'
                  : 'Collective member savings milestone'}
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setGoalInput(String(collectiveGoal));
                setGoalModalOpen(true);
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
              Adjust Goal
            </Button>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs text-[hsl(var(--muted-foreground))]">Current Progress</p>
                <p className="mt-0.5 text-2xl font-bold tabular-nums">
                  {formatNaira(totalSavings)}
                  <span className="ml-2 text-sm font-normal text-[hsl(var(--muted-foreground))]">
                    of {formatNaira(collectiveGoal)}
                  </span>
                </p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold tabular-nums text-[hsl(var(--primary))]">
                  {progressPct}%
                </p>
                <p className="text-xs text-[hsl(var(--muted-foreground))] tabular-nums">
                  {surplusAboveGoal > 0
                    ? `Exceeded by ${formatNaira(surplusAboveGoal)}`
                    : `${formatNaira(remainingToGoal)} remaining`}
                </p>
              </div>
            </div>

            {/* Segmented Visual Progress Bar */}
            <div>
              <div
                className="flex h-4 w-full overflow-hidden rounded-full bg-[hsl(var(--muted))]"
                role="progressbar"
                aria-valuenow={progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Collective member savings progress toward goal"
              >
                {typeBreakdown.map((seg) =>
                  seg.pctOfGoal > 0 ? (
                    <div
                      key={seg.type}
                      title={`${seg.label}: ${formatNaira(seg.amount)}`}
                      className="h-full transition-all duration-500"
                      style={{
                        width: `${seg.pctOfGoal}%`,
                        backgroundColor: seg.color,
                      }}
                    />
                  ) : null
                )}
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {typeBreakdown.map((seg) => (
                  <div
                    key={seg.type}
                    className="flex items-center justify-between rounded-lg border border-[hsl(var(--border))] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="font-medium">
                        {seg.label} ({formatNumber(seg.count)})
                      </span>
                    </div>
                    <span className="font-semibold tabular-nums">{formatNaira(seg.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Goal vs Current</CardTitle>
            <CardDescription>Collective savings benchmark (NGN)</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart
                data={goalChartData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${(Number(v) / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  contentStyle={{
                    background: 'hsl(var(--popover))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                  formatter={(v) => [formatNaira(Number(v)), 'Amount']}
                />
                <Bar dataKey="amount" radius={[6, 6, 0, 0]} barSize={40}>
                  {goalChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Input
          placeholder="Search member or account number..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="sm:max-w-xs"
        />
        <SelectField
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="sm:w-44"
        >
          <option value="all">All Types</option>
          <option value="flexible">Flexible</option>
          <option value="fixed">Fixed</option>
          <option value="target">Target</option>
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
                icon={PiggyBank}
                title="No savings accounts yet"
                description="Open a savings account for a co-operative member to track deposits and withdrawals."
                action={<Button onClick={openCreate}>Open First Account</Button>}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[hsl(var(--border))] text-left text-xs text-[hsl(var(--muted-foreground))]">
                    <th className="px-4 py-3 font-medium">Member Name</th>
                    <th className="px-4 py-3 font-medium">Account Number</th>
                    <th className="px-4 py-3 font-medium">Savings Type</th>
                    <th className="px-4 py-3 text-right font-medium">Balance</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[hsl(var(--border))]">
                  {filtered.map((acc) => (
                    <tr key={acc.id} className="hover:bg-[hsl(var(--muted)/0.45)]">
                      <td className="px-4 py-3 font-medium">{acc.member_name}</td>
                      <td className="px-4 py-3 font-mono-num text-xs text-[hsl(var(--muted-foreground))]">
                        {acc.account_number}
                      </td>
                      <td className="px-4 py-3 capitalize text-[hsl(var(--muted-foreground))]">
                        {acc.savings_type}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {formatNaira(acc.balance)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setTxTarget({ account: acc, mode: 'deposit' });
                              setTxAmount('');
                              setTxNotes('');
                            }}
                          >
                            <ArrowDownLeft className="h-3.5 w-3.5 text-[hsl(var(--success))]" />
                            Deposit
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setTxTarget({ account: acc, mode: 'withdrawal' });
                              setTxAmount('');
                              setTxNotes('');
                            }}
                          >
                            <ArrowUpRight className="h-3.5 w-3.5 text-[hsl(var(--warning))]" />
                            Withdraw
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Adjust Collective Savings Goal Modal */}
      <Modal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title="Adjust Collective Savings Goal"
        description="Set a target NGN savings milestone for the co-operative."
      >
        <form onSubmit={saveCustomGoal} className="space-y-4">
          <div className="space-y-1.5">
            <FieldLabel>Collective Savings Target (NGN)</FieldLabel>
            <Input
              type="number"
              required
              min={1}
              value={goalInput}
              onChange={(e) => setGoalInput(e.target.value)}
            />
          </div>
          <div className="flex items-center justify-between gap-2 pt-2">
            {customGoal ? (
              <Button type="button" variant="ghost" size="sm" onClick={resetGoalToDefault}>
                <RotateCcw className="h-3.5 w-3.5" />
                Reset to Default
              </Button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={() => setGoalModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Goal</Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Open Savings Account Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Open Savings Account"
        description="Link to an existing customer or enter a member name."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {customers.length > 0 && (
            <div className="space-y-1.5">
              <FieldLabel>Link Existing Customer (Optional)</FieldLabel>
              <SelectField
                value={form.customer_id}
                onChange={(e) => handleCustomerLink(e.target.value)}
              >
                <option value="">Unlinked / Manual entry</option>
                {customers.map((c) => {
                  const label = c.name || `${c.first_name || ''} ${c.last_name || ''}`.trim();
                  return (
                    <option key={c.id} value={c.id}>
                      {label} ({c.phone})
                    </option>
                  );
                })}
              </SelectField>
            </div>
          )}
          <div className="space-y-1.5">
            <FieldLabel>Member Name</FieldLabel>
            <Input
              required
              value={form.member_name}
              onChange={(e) => setForm({ ...form, member_name: e.target.value })}
              placeholder="Full name of account holder"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel>Account Number</FieldLabel>
              <Input
                required
                value={form.account_number}
                onChange={(e) => setForm({ ...form, account_number: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Savings Type</FieldLabel>
              <SelectField
                value={form.savings_type}
                onChange={(e) => setForm({ ...form, savings_type: e.target.value })}
              >
                <option value="flexible">Flexible</option>
                <option value="fixed">Fixed</option>
                <option value="target">Target</option>
              </SelectField>
            </div>
          </div>
          <div className="space-y-1.5">
            <FieldLabel>Opening Balance (NGN)</FieldLabel>
            <Input
              type="number"
              min={0}
              value={form.balance}
              onChange={(e) => setForm({ ...form, balance: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Creating...' : 'Create Account'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Quick Deposit / Withdrawal Modal */}
      <Modal
        open={Boolean(txTarget)}
        onClose={() => setTxTarget(null)}
        title={
          txTarget?.mode === 'deposit'
            ? `Deposit · ${txTarget.account.member_name}`
            : `Withdraw · ${txTarget?.account.member_name || ''}`
        }
        description={`Account ${txTarget?.account.account_number || ''} · Current balance ${formatNaira(
          txTarget?.account.balance
        )}`}
      >
        <form onSubmit={handleQuickTx} className="space-y-4">
          <div className="space-y-1.5">
            <FieldLabel>Amount (NGN)</FieldLabel>
            <Input
              type="number"
              required
              min={1}
              value={txAmount}
              onChange={(e) => setTxAmount(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <FieldLabel>Description / Reference</FieldLabel>
            <Input
              value={txNotes}
              onChange={(e) => setTxNotes(e.target.value)}
              placeholder="Optional transaction note"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setTxTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving
                ? 'Processing...'
                : txTarget?.mode === 'deposit'
                ? 'Confirm Deposit'
                : 'Confirm Withdrawal'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { UserCheck } from 'lucide-react';
import {
  Card,
  CardContent,
  EmptyState,
  Input,
  Modal,
  SelectField,
  SkeletonRows,
  StatusText,
} from '../../components/ui/Primitives';
import { formatDate, formatNaira, formatNumber } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type { CoopTransaction, Loan, SavingsAccount } from '../../types/database';

export function MemberDetailsPage() {
  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState<SavingsAccount[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [transactions, setTransactions] = useState<CoopTransaction[]>([]);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [selected, setSelected] = useState<SavingsAccount | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      const [{ data: sData }, { data: lData }, { data: tData }] = await Promise.all([
        supabase.from('savings').select('*').order('member_name'),
        supabase.from('loans').select('*').order('created_at', { ascending: false }),
        supabase
          .from('coop_transactions')
          .select('*')
          .order('transaction_date', { ascending: false }),
      ]);
      if (!active) return;
      setAccounts((sData as SavingsAccount[]) || []);
      setLoans((lData as Loan[]) || []);
      setTransactions((tData as CoopTransaction[]) || []);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const filtered = accounts.filter((a) => {
    const mSearch =
      a.member_name.toLowerCase().includes(search.toLowerCase()) ||
      a.account_number.toLowerCase().includes(search.toLowerCase());
    const mType = typeFilter === 'all' || a.savings_type === typeFilter;
    return mSearch && mType;
  });

  const totalBalance = accounts.reduce((sum, a) => sum + Number(a.balance || 0), 0);
  const avgBalance = accounts.length ? totalBalance / accounts.length : 0;

  const memberLoans = selected
    ? loans.filter(
        (l) =>
          l.savings_id === selected.id ||
          l.member_name.toLowerCase() === selected.member_name.toLowerCase()
      )
    : [];

  const memberTxs = selected
    ? transactions.filter(
        (t) =>
          t.savings_id === selected.id ||
          t.member_name.toLowerCase() === selected.member_name.toLowerCase()
      )
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Member Details</h1>
        <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
          Inspect individual member savings balances, active loans, and ledger history.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[hsl(var(--muted-foreground))]">Total Members</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{formatNumber(accounts.length)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[hsl(var(--muted-foreground))]">Total Savings Balance</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{formatNaira(totalBalance)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[hsl(var(--muted-foreground))]">Average Balance</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{formatNaira(avgBalance)}</p>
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
                icon={UserCheck}
                title="No member accounts found"
                description="Member accounts opened under Savings will appear here for detailed inspection."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[hsl(var(--border))] text-left text-xs text-[hsl(var(--muted-foreground))]">
                    <th className="px-4 py-3 font-medium">Member</th>
                    <th className="px-4 py-3 font-medium">Account Number</th>
                    <th className="px-4 py-3 font-medium">Savings Type</th>
                    <th className="px-4 py-3 text-right font-medium">Loans</th>
                    <th className="px-4 py-3 text-right font-medium">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[hsl(var(--border))]">
                  {filtered.map((acc) => {
                    const mLoans = loans.filter(
                      (l) =>
                        l.savings_id === acc.id ||
                        l.member_name.toLowerCase() === acc.member_name.toLowerCase()
                    );
                    return (
                      <tr
                        key={acc.id}
                        onClick={() => setSelected(acc)}
                        className="cursor-pointer hover:bg-[hsl(var(--muted)/0.55)]"
                      >
                        <td className="px-4 py-3 font-medium text-[hsl(var(--primary))]">
                          {acc.member_name}
                        </td>
                        <td className="px-4 py-3 font-mono-num text-xs text-[hsl(var(--muted-foreground))]">
                          {acc.account_number}
                        </td>
                        <td className="px-4 py-3 capitalize text-[hsl(var(--muted-foreground))]">
                          {acc.savings_type}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{mLoans.length}</td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums">
                          {formatNaira(acc.balance)}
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
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.member_name || 'Member Account'}
        description={`Account ${selected?.account_number || ''} · ${selected?.savings_type || ''} savings`}
        maxWidth="max-w-2xl"
      >
        {selected && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4 rounded-lg border border-[hsl(var(--border))] p-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-[hsl(var(--muted-foreground))]">Savings Balance</p>
                <p className="mt-1 text-lg font-bold tabular-nums">
                  {formatNaira(selected.balance)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[hsl(var(--muted-foreground))]">Total Loans</p>
                <p className="mt-1 text-lg font-bold tabular-nums">{memberLoans.length}</p>
              </div>
              <div>
                <p className="text-xs text-[hsl(var(--muted-foreground))]">Transactions</p>
                <p className="mt-1 text-lg font-bold tabular-nums">{memberTxs.length}</p>
              </div>
            </div>

            <div>
              <h4 className="mb-2 text-xs font-semibold text-[hsl(var(--muted-foreground))]">
                Loans
              </h4>
              {memberLoans.length === 0 ? (
                <p className="text-xs text-[hsl(var(--muted-foreground))]">No loans on record.</p>
              ) : (
                <div className="divide-y divide-[hsl(var(--border))] rounded-lg border border-[hsl(var(--border))]">
                  {memberLoans.map((l) => (
                    <div
                      key={l.id}
                      className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-semibold">
                          {l.loan_number || 'Loan'} · {formatNaira(l.total_repayment || l.amount)}
                        </p>
                        <p className="text-[hsl(var(--muted-foreground))]">
                          Repaid: {formatNaira(l.amount_repaid)}
                        </p>
                      </div>
                      <StatusText status={l.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-2 text-xs font-semibold text-[hsl(var(--muted-foreground))]">
                Recent Transactions
              </h4>
              {memberTxs.length === 0 ? (
                <p className="text-xs text-[hsl(var(--muted-foreground))]">
                  No transactions on record.
                </p>
              ) : (
                <div className="divide-y divide-[hsl(var(--border))] rounded-lg border border-[hsl(var(--border))]">
                  {memberTxs.slice(0, 8).map((tx) => (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between px-3.5 py-2 text-xs"
                    >
                      <div>
                        <p className="font-medium capitalize">
                          {tx.transaction_type.replace(/_/g, ' ')}
                        </p>
                        <p className="text-[hsl(var(--muted-foreground))]">
                          {formatDate(tx.transaction_date)}
                        </p>
                      </div>
                      <span className="font-semibold tabular-nums">{formatNaira(tx.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

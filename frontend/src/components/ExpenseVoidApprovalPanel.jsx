import { useEffect, useState } from "react";
import axiosClient from "../api/axiosClient";

const emptyForm = {
  void_reason: "",
};

export default function ExpenseVoidApprovalPanel({
  expense,
  storeCode,
  onClose,
  onSuccess,
  onError,
}) {
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setForm(emptyForm);
    setSubmitting(false);
  }, [expense?.id]);

  if (!expense) return null;

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function submitVoid(event) {
    event.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    try {
      const response = await axiosClient.delete(`/expenses/${expense.id}`, {
        data: form,
      });
      onSuccess?.(
        response.data.message ||
          "Expense voided; original evidence and staff identity preserved."
      );
    } catch (error) {
      onError?.(error);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="presentation"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "18px",
        background: "rgba(15, 23, 42, 0.72)",
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose?.();
      }}
    >
      <form
        className="section-card"
        onSubmit={submitVoid}
        style={{
          width: "min(560px, 100%)",
          maxHeight: "90vh",
          overflowY: "auto",
          margin: 0,
        }}
      >
        <div className="page-header" style={{ marginBottom: "12px" }}>
          <div>
            <h2 style={{ marginBottom: "4px" }}>Void Expense</h2>
            <p style={{ margin: 0 }}>
              {storeCode} · {expense.category} · GHS {Number(expense.amount || 0).toFixed(2)}
            </p>
          </div>
          <button
            type="button"
            className="secondary-button"
            onClick={onClose}
            disabled={submitting}
          >
            Close
          </button>
        </div>

        <div className="warning-box">
          The original expense remains in the ledger. Your signed-in management account, reason, and linked financial reversal are recorded automatically. No separate approval is required.
        </div>

        <label htmlFor="expense-void-reason">Reason for voiding</label>
        <textarea
          id="expense-void-reason"
          name="void_reason"
          value={form.void_reason}
          onChange={handleChange}
          minLength={8}
          maxLength={1000}
          required
          autoFocus
          placeholder="Explain the error and the correction required"
        />

        <button type="submit" className="small-danger" disabled={submitting}>
          {submitting ? "Voiding expense..." : "Void Expense & Record Evidence"}
        </button>
      </form>
    </div>
  );
}

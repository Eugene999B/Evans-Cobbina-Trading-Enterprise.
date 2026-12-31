const express = require("express");
const { pool } = require("../config/db");
const { requireAuth } = require("../middleware/authMiddleware");
const { requireAnyPermission } = require("../middleware/permissionMiddleware");

const router = express.Router();

// GET /api/receipts/sales/:id/pdf
router.get("/sales/:id/pdf", requireAuth, requireAnyPermission("page.spare_parts.sales_history.view","page.spare_parts.new_sale.view"), async (req, res) => {
  try {
    const { id } = req.params;
    const selectedBranchId = Number(req.user?.branch_id || 0);
    if (!Number.isSafeInteger(selectedBranchId) || selectedBranchId <= 0) return res.status(404).json({status:"error",message:"Receipt not found in the selected store."});

    const [sales] = await pool.query(
      `SELECT
        s.id,
        s.branch_id,
        s.receipt_number,
        s.customer_name,
        s.customer_phone,
        s.subtotal,
        s.discount_amount,
        s.tax_amount,
        s.total,
        s.payment_type,
        s.amount_tendered,
        s.amount_paid,
        s.exchange_credit,
        s.change_due,
        s.balance,
        s.sale_status,
        s.is_voided,
        s.void_reason,
        s.voided_at,
        s.created_at,
        u.full_name AS staff_name,
        vu.full_name AS voided_by_name
       FROM sales s
       LEFT JOIN users u ON s.staff_id = u.id
       LEFT JOIN users vu ON s.voided_by = vu.id
       WHERE s.id = ? AND s.branch_id = ?
       LIMIT 1`,
      [id, selectedBranchId]
    );

    if (sales.length === 0) {
      return res.status(404).json({
        status: "error",
        message: "Receipt not found in the selected store.",
      });
    }

    const sale = sales[0];
    if (!selectedBranchId || Number(sale.branch_id) !== selectedBranchId) {
      return res.status(404).json({status:"error",message:"Receipt not found in the selected store."});
    }

    const [items] = await pool.query(
      `SELECT
        id,
        product_id,
        product_name,
        quantity,
        unit_price,
        line_total
       FROM sale_items
       WHERE sale_id = ?
       ORDER BY id ASC`,
      [id]
    );

    const [[branch]] = await pool.query("SELECT name FROM branches WHERE id=?", [sale.branch_id]);
    const [settingsRows] = await pool.query("SELECT business_phone FROM settings WHERE branch_id=? ORDER BY id DESC LIMIT 1",[sale.branch_id]);
    const settings = settingsRows[0] || {};
    const [[issuer]] = await pool.query("SELECT full_name,username FROM users WHERE id=?",[req.user.id]);
    settings.printed_by=issuer?.full_name||issuer?.username||"Not recorded";
    if (settings.business_phone && /0249469080|0249995510|0543421127/.test(settings.business_phone)) settings.business_phone = null;
    const proof = require("../services/evansDocumentProof");
    proof.recordReceipt(sale, branch?.name || "Trading branch");
    const filename = String(sale.receipt_number || "receipt").replace(/[^A-Za-z0-9_.-]/g,"_")+".pdf";
    res.setHeader("Content-Type","application/pdf");
    res.setHeader("Content-Disposition",`attachment; filename="${filename}"`);
    res.setHeader("Cache-Control","private, no-store");
    return require("../services/evansReceiptPdf").renderReceipt(res,sale,items,branch?.name||"Trading branch",settings,req.query.paper==="a4");
  } catch (error) {
    console.error("Receipt PDF error:", error);

    if(res.headersSent) return res.destroy();
    return res.status(500).json({
      status: "error",
      message: "Failed to generate receipt PDF.",
    });
  }
});

module.exports = router;

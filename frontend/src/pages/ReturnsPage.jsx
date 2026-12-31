import {useRecordOpen} from "../workspace/RecordSearch";
import {ModuleTools,ToolButton} from "../workspace/ModuleTools";
import DateRangeShortcuts from "../workspace/DateRangeShortcuts";
import { useEffect, useMemo, useRef, useState } from "react";
import axiosClient from "../api/axiosClient";
import { useAuth } from "../context/AuthContext";
import EvansReturnSettlement from "../components/EvansReturnSettlement";
import "./ReturnsPage.css";

export default function ReturnsPage() {
  const filterRequest=useRef(0);
  useRecordOpen("return",r=>{setReturnSearch(r.title);setFrom("");setTo("");setReturnKind("all");loadReturns({record_id:r.id,search:"",from:"",to:""}).catch(()=>{});});
  const { user, branchId, branchCode, branchName, branchLocation } = useAuth();
  const role = String(user?.role || "").toLowerCase();
  const requestOnly = !["admin","manager"].includes(role);
  const canReadHistory = ["admin","manager","auditor"].includes(role);

  const currentStoreCode =
    branchCode || user?.branch_code || user?.selected_branch?.branch_code ||
    user?.selected_branch?.code || "STORE";
  const currentStoreName =
    branchName || user?.branch_name || user?.selected_branch?.branch_name ||
    user?.selected_branch?.name || "Selected Store";
  const currentStoreLocation =
    branchLocation || user?.branch_location ||
    user?.selected_branch?.branch_location || user?.selected_branch?.location || "";

  const [sales, setSales] = useState([]);
  const [selectedSaleId, setSelectedSaleId] = useState("");
  const saleItemsRequest = useRef(0);
  const [selectedSale, setSelectedSale] = useState(null);
  const [saleItems, setSaleItems] = useState([]);
  const [returnsList, setReturnsList] = useState([]);
  const [returnKind,setReturnKind]=useState("all");
  const displayedReturns=returnsList.filter(r=>returnKind==="all"||(returnKind==="exchange"?r.settlement_outcome==="exchange":returnKind==="refund"?r.return_type==="refund":r.return_type!=="refund"&&r.settlement_outcome!=="exchange"));
  const [summary, setSummary] = useState({
    return_count: 0,
    total_quantity_returned: 0,
    total_refunded: 0,
  });
  const [saleSearch, setSaleSearch] = useState("");
  const [returnSearch, setReturnSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function formatMoney(value) {
    return `GHS ${Number(value || 0).toFixed(2)}`;
  }

  function getRecordStoreCode(record) {
    return record?.branch_code || record?.store_code || currentStoreCode;
  }

  function getRecordStoreName(record) {
    return record?.branch_name || record?.store_name || currentStoreName;
  }

  function apiMessage(requestError, fallback) {
    return requestError?.response?.data?.message || fallback;
  }

  async function loadSales() {
    const response = await axiosClient.get("/returns/sales", {
      params: { search: saleSearch },
    });
    setSales(response.data.sales || []);
  }

  async function loadReturns(overrides=null) {
    const request=++filterRequest.current;
    if (!canReadHistory) return;
    const response = await axiosClient.get("/returns", {
      params: overrides && !overrides.nativeEvent ? overrides : { search: returnSearch, from, to },
    });
    if(request!==filterRequest.current)return;
    setReturnsList(response.data.returns || []);
    setSummary(response.data.summary || {});
  }

  async function loadPageData() {
    setError("");
    try {
      await Promise.all([loadSales(), loadReturns()]);
    } catch (requestError) {
      setError(
        apiMessage(
          requestError,
          "Failed to load returns."
        )
      );
    }
  }

  async function loadSaleItems(saleId) {
    const requestId = ++saleItemsRequest.current;
    setError("");
    if (!saleId) {
      setSelectedSale(null);
      setSaleItems([]);
      return;
    }

    try {
      const response = await axiosClient.get(`/returns/sales/${saleId}/items`);
      if (requestId !== saleItemsRequest.current) return;
      setSelectedSale({
        ...(response.data.sale || {}),
        branch_code:
          response.data.sale?.branch_code || response.data.sale?.store_code || currentStoreCode,
        branch_name:
          response.data.sale?.branch_name || response.data.sale?.store_name || currentStoreName,
        branch_location:
          response.data.sale?.branch_location || response.data.sale?.store_location || currentStoreLocation,
      });
      setSaleItems(response.data.items || []);
    } catch (requestError) {
      if (requestId === saleItemsRequest.current) setError(apiMessage(requestError, "Failed to load sale items."));
    }
  }

  useEffect(() => {
    // Never keep a receipt from the previously selected store on screen.
    saleItemsRequest.current += 1;
    setSelectedSaleId("");
    setSelectedSale(null);
    setSaleItems([]);
    loadPageData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId]);

  function handleSaleSelect(event) {
    const saleId = event.target.value;
    setSelectedSaleId(saleId);
    setSelectedSale(null);
    setSaleItems([]);
    loadSaleItems(saleId);
  }

  async function handleMultiReturnResult(result) {
    setMessage(result?.message || "");
    setError(result?.error || "");

    if (result?.pendingApproval) window.dispatchEvent(new Event("store-request-submitted"));
    if (!result?.pendingApproval) {
      await Promise.all([
        loadSaleItems(selectedSaleId),
        loadReturns(),
        loadSales(),
      ]);
    } else {
      await Promise.all([loadSaleItems(selectedSaleId), loadSales()]);
    }
  }

  if (!["admin", "manager", "auditor", "cashier", "staff"].includes(role)) {
    return (
      <div>
        <div className="page-header">
          <div>
            <h1>Access Denied</h1>
            <p>
              You are not allowed to open Returns for {currentStoreCode} — {currentStoreName}.
            </p>
          </div>
        </div>
        <div className="error-box">
          This account cannot submit returns.
        </div>
      </div>
    );
  }

  return (
    <div className="returns-security-page">
      <ModuleTools context={<> Returns desk · {currentStoreName} </>}><ToolButton icon="refresh" onClick={loadPageData}>Refresh returns</ToolButton></ModuleTools>
      <div className="ev2-policy"><small>{requestOnly ? "Stock and money change only after a manager or administrator approves your return." :
            "Your returns are recorded immediately."}
          {role === "manager" && " Returns involving money back notify the Boss, administrators and auditor."}</small></div>

      {message && <div className="success-box">{message}</div>}
      {error && <div className="error-box">{error}</div>}

      {canReadHistory && <div className="cards-grid returns-summary-grid">
        <div className="stat-card">
          <span>{currentStoreCode} Total Return Records</span>
          <strong>{summary.return_count || 0}</strong>
        </div>
        <div className="stat-card">
          <span>{currentStoreCode} Total Quantity Returned</span>
          <strong>{summary.total_quantity_returned || 0}</strong>
        </div>
        <div className="stat-card">
          <span>{currentStoreCode} Money Returned to Customers</span>
          <strong>{formatMoney(summary.total_refunded || 0)}</strong>
        </div>
      </div>}

      <div className="two-column returns-grid">
        <div className="section-card">
          <h2>Find Sale - {currentStoreCode}</h2>
          <label>Search Receipt / Customer / Phone</label>
          <div className="inline-search">
            <input
              value={saleSearch}
              onChange={(event) => setSaleSearch(event.target.value)}
              placeholder="Receipt, customer or phone"
            />
            <button type="button" onClick={loadSales}>Search</button>
          </div>

          <label>Select Sale</label>
          <select value={selectedSaleId} onChange={handleSaleSelect}>
            <option value="">Select receipt</option>
            {sales.map((sale) => (
              <option key={sale.id} value={sale.id}>
                {getRecordStoreCode(sale)} — {sale.receipt_number} — {sale.customer_name || "Walk-in"} — {formatMoney(sale.total)}
              </option>
            ))}
          </select>

          {selectedSale && (
            <div className="selected-sale-box">
              <h3>Selected Sale</h3>
              <p><strong>Store:</strong> {getRecordStoreCode(selectedSale)} — {getRecordStoreName(selectedSale)}</p>
              <p><strong>Receipt:</strong> {selectedSale.receipt_number}</p>
              <p><strong>Customer:</strong> {selectedSale.customer_name || "Walk-in Customer"}</p>
              <p><strong>Phone:</strong> {selectedSale.customer_phone || "-"}</p>
              <p><strong>Total:</strong> {formatMoney(selectedSale.total)}</p>
              <p><strong>Date:</strong> {new Date(selectedSale.created_at).toLocaleString()}</p>
            </div>
          )}
        </div>

        <EvansReturnSettlement
          saleId={selectedSaleId}
          saleItems={saleItems}
          storeCode={currentStoreCode}
          storeName={currentStoreName}
          onResult={handleMultiReturnResult}
          requestOnly={requestOnly}
        />


      </div>

      {saleItems.length > 0 && (
        <div className="section-card">
          <h2>Items in Selected Sale - {currentStoreCode}</h2>
          <div className="returns-table-wrap">
            <table>
              <thead>
                <tr><th>Product</th><th>Sold</th><th>Returned</th><th>Remaining</th><th>Unit Price</th></tr>
              </thead>
              <tbody>
                {saleItems.map((item) => (
                  <tr key={item.product_id} className={Number(item.remaining_quantity) <= 0 ? "returned-row" : ""}>
                    <td><strong>{item.product_name}</strong></td>
                    <td>{item.quantity_sold}</td>
                    <td>{item.returned_quantity}</td>
                    <td>{item.remaining_quantity}</td>
                    <td>{formatMoney(item.unit_price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {canReadHistory && <>
      <div className="section-card">
        <h2>Find return records · {currentStoreCode}</h2>
        <DateRangeShortcuts from={from} to={to} automatic onChange={range=>{setFrom(range.from);setTo(range.to);loadReturns({search:returnSearch,...range}).catch(e=>setError(e.response?.data?.message||"Could not load the selected period."))}}/>
        <div className="filter-grid ev-smart-filter">
          <div><label>Search</label><input value={returnSearch} onChange={(event) => setReturnSearch(event.target.value)} placeholder="Receipt, customer, product or reason" /></div>
          <div><label>From Date</label><input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></div>
          <div><label>To Date</label><input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></div>
          <div className="filter-actions">
            <button type="button" onClick={loadReturns}>Apply</button>
            <button type="button" className="secondary-button" onClick={() => {
              setReturnSearch("");
              setFrom("");
              setTo("");
              loadReturns({search:"",from:"",to:""});
            }}>Clear</button>
          </div>
        </div>
      </div>

      <div className="section-card">
        <h2>Processed return register · {currentStoreCode}</h2>
        <div className="evx-inventory-tools"><div className="evx-filter-chips" role="group" aria-label="Return outcome">{[["all","All returns"],["refund","Money back"],["exchange","Exchanges"],["goods","Goods only"]].map(([id,label])=><button type="button" key={id} aria-pressed={returnKind===id} onClick={()=>setReturnKind(id)}>{label}</button>)}</div><span className="evx-inventory-count">{displayedReturns.length} of {returnsList.length} loaded returns</span></div>
        {displayedReturns.length === 0 ? (
          <p>No executed returns recorded yet for {currentStoreCode}.</p>
        ) : (
          <div className="returns-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th><th>Store</th><th>Receipt</th><th>Customer</th>
                  <th>Product</th><th>Quantity</th><th>Return Outcome</th><th>Money Returned</th>
                  <th>Recorded / Approved</th><th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {displayedReturns.map((returnItem) => (
                  <tr key={returnItem.id}>
                    <td>{new Date(returnItem.returned_at).toLocaleString()}</td>
                    <td>{getRecordStoreCode(returnItem)}</td>
                    <td>{returnItem.receipt_number || "-"}</td>
                    <td>{returnItem.customer_name || "Walk-in"}<br /><small>{returnItem.customer_phone || "-"}</small></td>
                    <td><strong>{returnItem.product_name || "-"}</strong></td>
                    <td>{returnItem.quantity}</td>
                    <td>{returnItem.settlement_outcome==="exchange"?"Exchange · "+(returnItem.exchange_receipt||"Replacement"):returnItem.return_type === "refund" ? "Goods + money back" : "Goods only — debt adjustment"}{returnItem.exchange_receipt&&<><br/><small>Credit applied {formatMoney(returnItem.exchange_credit)} · replacement {formatMoney(returnItem.exchange_total)} · balance {formatMoney(returnItem.exchange_balance)}{returnItem.additional_payment_reference? " · Payment ref "+returnItem.additional_payment_reference:""}</small></>}{Number(returnItem.debt_reduction)>0&&<><br/><small>Original debt reduced {formatMoney(returnItem.debt_reduction)}</small></>}</td>
                    <td><strong>{formatMoney(returnItem.refund_amount)}</strong><br /><small>{returnItem.return_type === "refund" ? String(returnItem.refund_method || "unknown").toUpperCase() : "No payout"} {returnItem.refund_reference ? `· ${returnItem.refund_reference}` : ""}</small>{Number(returnItem.refund_amount)>0&&<><br/><small>Source: {({"today_closing":"Today’s closing","prior_day_reserve":"Prior-day retained funds","treasury":"Treasury","external":"Separate funds"})[returnItem.funding_source]||"Today’s closing"} {returnItem.funding_reference||""}</small></>}</td>
                    <td>{returnItem.returned_by_name || "System"}<br /><small>{returnItem.approved_by && Number(returnItem.approved_by)===Number(returnItem.returned_by)?"Direct management action":"Reviewed: "+(returnItem.approved_by_name||"Not required")}</small></td>
                    <td>{returnItem.reason}{returnItem.stock_disposition==="damaged"&&<><br/><small>Damaged · excluded from sellable stock</small></>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      </>}
    </div>
  );
}

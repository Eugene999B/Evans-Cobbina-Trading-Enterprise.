import {useAuth} from "../context/AuthContext";
import DebtHistoryPanel from "../components/DebtHistoryPanel";
import LegacyDebtsPage from "./LegacyDebtsPage";

export default function DebtsPage() {
  const {user,branchId}=useAuth();
  return (
    <div className="top-only-debt-desk evans-debts">
      <LegacyDebtsPage/>
      <DebtHistoryPanel key={branchId||user?.branch_id||user?.default_branch_id}/>
    </div>
  );
}

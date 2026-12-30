import CustomerIdentityEditorPanel from "../components/CustomerIdentityEditorPanel";
import CustomerStatementWorkspacePage from "./CustomerStatementWorkspacePage";

export default function CustomerStatementPage() {
  return (
    <>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: "0 0 12px" }}>
        <CustomerIdentityEditorPanel title="Edit Customer Details" />
      </div>
      <CustomerStatementWorkspacePage />
    </>
  );
}

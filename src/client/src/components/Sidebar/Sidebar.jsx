// Imports
import "./Sidebar.css";
import { useState } from "react";

export default function Sidebar({ currentPage, onNavigate, user, onLogout }) {
  // Sidebar collapse/expand state
  const [isCollapsed, setIsCollapsed] = useState(false);

  // Navigation menu items with full labels, short labels (for collapsed state), and icons
  const navItems = [
    { id: "home", label: "HOME", shortLabel: "HOME", icon: "🏠" },
    { id: "research", label: "RESEARCH", shortLabel: "RSCH", icon: "📊" },
    { id: "portfolio-edit", label: "EDIT PORTFOLIO", shortLabel: "PORT", icon: "💼" },
    { id: "risk-profile", label: "RISK PROFILE", shortLabel: "RISK", icon: "⚠️" },
    { id: "share-portfolio", label: "SHARE PORTFOLIO", shortLabel: "SHARE", icon: "🔗" },
    { id: "news", label: "NEWS", shortLabel: "NEWS", icon: "📰" },
    { id: "about", label: "ABOUT CM FINANCE", shortLabel: "ABOUT", icon: "ℹ️" },
  ];

  return (
    <div className={`sidebar ${isCollapsed ? "sidebar--collapsed" : ""}`}>
      {/* Sidebar header: brand name, user email, and account settings (hidden when collapsed) */}
      <div className="sidebar-header">
        <div className="sidebar-brand">
          <span className="sidebar-brand-text">
            {isCollapsed ? "CM" : "CM FINANCE"}
          </span>
        </div>
        {!isCollapsed && (
          <>
            <div className="sidebar-user">{user?.email}</div>
            <button
              className={`sidebar-account-settings ${
                currentPage === "account-settings" ? "sidebar-account-settings--active" : ""
              }`}
              onClick={() => onNavigate("account-settings")}
              title="Account Settings"
            >
              Account Settings
            </button>
          </>
        )}
      </div>

      {/* Navigation menu: renders all nav items with icons and labels (short labels when collapsed) */}
      <nav className="sidebar-nav">
        {navItems.map((item) => (
          <button
            key={item.id}
            className={`sidebar-nav-item ${
              currentPage === item.id ? "sidebar-nav-item--active" : ""
            }`}
            onClick={() => onNavigate(item.id)}
            title={item.label}
          >
            {!isCollapsed && <span className="sidebar-nav-icon">{item.icon}</span>}
            <span className="sidebar-nav-label">
              {isCollapsed ? item.shortLabel : item.label}
            </span>
          </button>
        ))}
      </nav>

      {/* Sidebar footer: logout button and collapse/expand toggle */}
      <div className="sidebar-footer">
        <button className="sidebar-logout-btn" onClick={onLogout}>
          <span>{isCollapsed ? "EXIT" : "LOGOUT"}</span>
        </button>
        <button 
          className="sidebar-toggle-btn" 
          onClick={() => setIsCollapsed(!isCollapsed)}
          title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <span>{isCollapsed ? "»" : "«"}</span>
        </button>
      </div>
    </div>
  );
}


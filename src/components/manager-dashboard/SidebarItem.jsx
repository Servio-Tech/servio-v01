import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";

function SidebarItem({ navItem, isSelected, onSelect }) {
  return (
    <ListItem disablePadding>
      <ListItemButton
        selected={isSelected}
        onClick={onSelect}
        aria-current={isSelected ? "page" : undefined}
        sx={{
          position: "relative", minHeight: 48, borderRadius: 2, px: 1.5, py: 0.9, gap: 1.5,
          color: isSelected ? "primary.main" : "text.secondary",
          transition: "background-color .18s ease, color .18s ease",
          "&:hover": { bgcolor: "action.hover", color: "text.primary" },
          "&.Mui-selected, &.Mui-selected:hover": { bgcolor: "action.selected", color: "primary.main" },
          "&.Mui-selected::before": { content: '\"\"', position: "absolute", insetInlineStart: 0, top: 9, bottom: 9, width: 3, borderRadius: 3, bgcolor: "primary.main" },
        }}
      >
        <ListItemIcon sx={{ minWidth: 0, color: "inherit", "& .MuiSvgIcon-root": { fontSize: 21 } }}>{navItem.icon}</ListItemIcon>
        <ListItemText primary={navItem.label} primaryTypographyProps={{ fontSize: ".92rem", fontWeight: isSelected ? 800 : 600, sx: { textAlign: "start", lineHeight: 1.4 } }} />
      </ListItemButton>
    </ListItem>
  );
}

export default SidebarItem;

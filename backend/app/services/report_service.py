"""
PDF report generation service for KRONOS incidents and session summaries.
Uses ReportLab to build structured, professional cybersecurity reports.
"""

import io
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    HRFlowable,
    KeepTogether,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.models.user import IncidentRecord

# Color palette: Dark Violet / Slate SOC Theme
C_PRIMARY = colors.HexColor("#6D28D9")   # Deep Violet
C_SECONDARY = colors.HexColor("#A855F7") # Electric Violet
C_TEXT = colors.HexColor("#1E293B")      # Slate 800
C_MUTED = colors.HexColor("#64748B")     # Slate 500
C_BG_HEADER = colors.HexColor("#F8FAFC") # Slate 50
C_BORDER = colors.HexColor("#E2E8F0")    # Slate 200
C_CRIT = colors.HexColor("#DC2626")      # Crimson
C_HIGH = colors.HexColor("#EA580C")      # Orange
C_MED = colors.HexColor("#D97706")       # Amber
C_LOW = colors.HexColor("#16A34A")       # Green

FINAL_REPORT_PATH = (
    Path(__file__).resolve().parents[3] / "docs" / "model_reports" / "reports" / "FINAL_REPORT.md"
)


def _get_styles():
    styles = getSampleStyleSheet()
    
    title_style = ParagraphStyle(
        "KRONOSTitle",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=20,
        leading=24,
        textColor=C_PRIMARY,
    )
    subtitle_style = ParagraphStyle(
        "KRONOSSubtitle",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=12,
        textColor=C_MUTED,
    )
    h2_style = ParagraphStyle(
        "KRONOSH2",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=12,
        leading=16,
        textColor=C_PRIMARY,
        spaceBefore=10,
        spaceAfter=4,
    )
    body_style = ParagraphStyle(
        "KRONOSBody",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=13,
        textColor=C_TEXT,
    )
    bold_style = ParagraphStyle(
        "KRONOSBold",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=9,
        leading=13,
        textColor=C_TEXT,
    )
    th_style = ParagraphStyle(
        "KRONOSTH",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=8,
        leading=11,
        textColor=colors.white,
    )
    td_style = ParagraphStyle(
        "KRONOSTD",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=8,
        leading=11,
        textColor=C_TEXT,
    )
    td_mono = ParagraphStyle(
        "KRONOSTDMono",
        parent=styles["Normal"],
        fontName="Courier",
        fontSize=7.5,
        leading=10,
        textColor=C_TEXT,
    )
    return {
        "title": title_style,
        "subtitle": subtitle_style,
        "h2": h2_style,
        "body": body_style,
        "bold": bold_style,
        "th": th_style,
        "td": td_style,
        "td_mono": td_mono,
    }


def generate_incident_pdf(incident: IncidentRecord) -> bytes:
    """Generate a single-incident SOC investigation PDF."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        rightMargin=36,
        leftMargin=36,
        topMargin=36,
        bottomMargin=36,
    )
    
    st = _get_styles()
    elements = []

    # Header Banner
    elements.append(Paragraph("KRONOS SOC Incident Investigation Report", st["title"]))
    elements.append(
        Paragraph(
            f"Automated Multi-Agent Incident Report · Generated {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')}",
            st["subtitle"],
        )
    )
    elements.append(Spacer(1, 8))
    elements.append(HRFlowable(width="100%", thickness=1.5, color=C_PRIMARY, spaceAfter=12))

    # Parse full_report JSON if present
    full_data: dict[str, Any] = {}
    if incident.full_report:
        try:
            full_data = json.loads(incident.full_report)
        except Exception:
            full_data = {}

    evidence_statements = full_data.get("evidence", {}).get("evidence_statements", [])
    if not evidence_statements and incident.evidence_summary:
        evidence_statements = [incident.evidence_summary]

    top_features = full_data.get("explanation", {}).get("top_features") or full_data.get("top_features") or []
    raw_score = float(incident.risk_score or 0.0)
    norm_score = (
        round(raw_score * 100.0, 1)
        if 0.0 < raw_score <= 1.0 and (incident.risk_label or "") in ("Medium", "High", "Critical")
        else round(raw_score, 1)
    )

    mitre_data = full_data.get("context") or full_data.get("rag_enrichment") or {}
    mitigation_data = full_data.get("mitigation") or {}

    # Overview Table
    overview_table_data = [
        [
            Paragraph("Incident ID", st["bold"]),
            Paragraph(f"#{incident.id}", st["body"]),
            Paragraph("Timestamp", st["bold"]),
            Paragraph(str(incident.timestamp), st["body"]),
        ],
        [
            Paragraph("Target / Source IP", st["bold"]),
            Paragraph(incident.source_ip or "Local Network", st["body"]),
            Paragraph("Request ID", st["bold"]),
            Paragraph(str(incident.request_id)[:18] + "...", st["td_mono"]),
        ],
        [
            Paragraph("Attack Type", st["bold"]),
            Paragraph(incident.attack_type, st["bold"]),
            Paragraph("Confidence", st["bold"]),
            Paragraph(f"{incident.confidence * 100:.1f}%", st["body"]),
        ],
        [
            Paragraph("Risk Classification", st["bold"]),
            Paragraph(f"{incident.risk_label} (Score: {norm_score:.1f}/100)", st["bold"]),
            Paragraph("Status", st["bold"]),
            Paragraph("Mitigated (Blocked)" if incident.mitigated else f"{incident.status or 'Active / Pending Action'}", st["body"]),
        ],
        [
            Paragraph("Occurrences", st["bold"]),
            Paragraph(str(incident.occurrence_count), st["body"]),
            Paragraph("Pipeline Latency", st["bold"]),
            Paragraph(f"{incident.pipeline_latency_ms or 0:.1f} ms", st["body"]),
        ],
    ]

    t_overview = Table(overview_table_data, colWidths=[1.4 * inch, 2.0 * inch, 1.4 * inch, 2.4 * inch])
    t_overview.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), C_BG_HEADER),
            ("BOX", (0, 0), (-1, -1), 0.5, C_BORDER),
            ("INNERGRID", (0, 0), (-1, -1), 0.5, C_BORDER),
            ("TOPPADDING", (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ])
    )
    elements.append(t_overview)
    elements.append(Spacer(1, 10))

    # Section 2: Evidence & Behavioral Analysis
    elements.append(Paragraph("1. Evidence & TreeSHAP Feature Attribution", st["h2"]))
    if evidence_statements:
        for stmt in evidence_statements:
            elements.append(Paragraph(f"• {stmt}", st["body"]))
            elements.append(Spacer(1, 2))
    else:
        elements.append(Paragraph("No anomalous SHAP feature deviations recorded.", st["body"]))

    if isinstance(top_features, list) and top_features:
        shap_rows = [
            [Paragraph("Feature", st["th"]), Paragraph("Observed Value", st["th"]), Paragraph("SHAP Impact", st["th"])]
        ]
        for feat in top_features[:6]:
            fname = str(feat.get("feature", "unknown"))
            fval = feat.get("value", 0.0)
            sval = feat.get("shap_value", feat.get("contribution", 0.0))
            shap_rows.append([
                Paragraph(fname, st["td_mono"]),
                Paragraph(f"{float(fval):.4g}" if isinstance(fval, (int, float)) else str(fval), st["td"]),
                Paragraph(f"{float(sval):+.4f}" if isinstance(sval, (int, float)) else str(sval), st["td"]),
            ])
        t_shap = Table(shap_rows, colWidths=[3.0 * inch, 2.1 * inch, 2.1 * inch])
        t_shap.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), C_PRIMARY),
                ("BOX", (0, 0), (-1, -1), 0.5, C_BORDER),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, C_BORDER),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ])
        )
        elements.append(Spacer(1, 4))
        elements.append(t_shap)

    elements.append(Spacer(1, 10))

    # Section 3: MITRE ATT&CK Threat Mapping
    elements.append(Paragraph("2. Threat Intelligence & MITRE ATT&CK Mapping", st["h2"]))
    tech_id = mitre_data.get("mitre_technique") or "T1498"
    tech_name = mitre_data.get("technique_name") or "Network Denial of Service"
    description = mitre_data.get("description") or "Observed traffic displays automated anomaly characteristics."
    
    mitre_table = [
        [Paragraph("Technique ID", st["bold"]), Paragraph(tech_id, st["body"])],
        [Paragraph("Technique Name", st["bold"]), Paragraph(tech_name, st["bold"])],
        [Paragraph("Behavioral Summary", st["bold"]), Paragraph(description, st["body"])],
    ]
    t_mitre = Table(mitre_table, colWidths=[1.8 * inch, 5.4 * inch])
    t_mitre.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (0, -1), C_BG_HEADER),
            ("BOX", (0, 0), (-1, -1), 0.5, C_BORDER),
            ("INNERGRID", (0, 0), (-1, -1), 0.5, C_BORDER),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("TOPPADDING", (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ])
    )
    elements.append(t_mitre)
    elements.append(Spacer(1, 10))

    # Section 4: Recommended & Applied Mitigation
    elements.append(Paragraph("3. Incident Response & Containment", st["h2"]))
    mit_action = (
        mitigation_data.get("action_type")
        or (f"Priority: {mitigation_data['priority']}" if mitigation_data.get("priority") else None)
        or "Isolate or Rate-Limit Host"
    )
    mit_desc = (
        mitigation_data.get("recommended_action")
        or mitigation_data.get("description")
        or mitre_data.get("recommended_mitigation")
        or "Apply firewall block rule to abusive source IP."
    )

    resp_table = [
        [Paragraph("Action Type", st["bold"]), Paragraph(mit_action, st["body"])],
        [Paragraph("Response Strategy", st["bold"]), Paragraph(mit_desc, st["body"])],
        [Paragraph("Mitigation State", st["bold"]), Paragraph("APPLIED" if incident.mitigated else "NOT APPLIED (Analyst review required)", st["bold"])],
    ]
    t_resp = Table(resp_table, colWidths=[1.8 * inch, 5.4 * inch])
    t_resp.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (0, -1), C_BG_HEADER),
            ("BOX", (0, 0), (-1, -1), 0.5, C_BORDER),
            ("INNERGRID", (0, 0), (-1, -1), 0.5, C_BORDER),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("TOPPADDING", (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ])
    )
    elements.append(t_resp)
    elements.append(Spacer(1, 14))

    # Footer Notice
    elements.append(HRFlowable(width="100%", thickness=0.5, color=C_BORDER, spaceAfter=6))
    elements.append(
        Paragraph(
            "Confidential KRONOS Incident Audit Report · Generated by Explainable Multi-Agent IoT Defense Pipeline",
            st["subtitle"],
        )
    )

    doc.build(elements)
    return buffer.getvalue()


def generate_session_summary_pdf(incidents: list[IncidentRecord]) -> bytes:
    """Generate overall SOC session summary PDF report."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        rightMargin=36,
        leftMargin=36,
        topMargin=36,
        bottomMargin=36,
    )
    st = _get_styles()
    elements = []

    # Title & Subtitle
    elements.append(Paragraph("KRONOS SOC Executive Session Report", st["title"]))
    elements.append(
        Paragraph(
            f"Comprehensive Security Posture & Detection Audit · Generated {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')}",
            st["subtitle"],
        )
    )
    elements.append(Spacer(1, 8))
    elements.append(HRFlowable(width="100%", thickness=1.5, color=C_PRIMARY, spaceAfter=12))

    # Summary Statistics
    total_incidents = len(incidents)
    high_critical = sum(1 for i in incidents if i.risk_label in ("High", "Critical"))
    mitigated = sum(1 for i in incidents if i.mitigated)

    # Risk Breakdown
    risk_counts: dict[str, int] = {"Low": 0, "Medium": 0, "High": 0, "Critical": 0}
    attack_counts: dict[str, int] = {}

    for i in incidents:
        risk_counts[i.risk_label] = risk_counts.get(i.risk_label, 0) + 1
        attack_counts[i.attack_type] = attack_counts.get(i.attack_type, 0) + 1

    stats_table_data = [
        [
            Paragraph("Total Incidents", st["bold"]),
            Paragraph(str(total_incidents), st["bold"]),
            Paragraph("High / Critical Risk", st["bold"]),
            Paragraph(str(high_critical), st["bold"]),
        ],
        [
            Paragraph("Neutralized Threats", st["bold"]),
            Paragraph(f"{mitigated} ({ (mitigated / total_incidents * 100) if total_incidents else 0:.1f}%)", st["body"]),
            Paragraph("Earliest Record", st["bold"]),
            Paragraph(str(incidents[-1].timestamp) if incidents else "N/A", st["body"]),
        ],
    ]
    t_stats = Table(stats_table_data, colWidths=[1.8 * inch, 1.8 * inch, 1.8 * inch, 1.8 * inch])
    t_stats.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), C_BG_HEADER),
            ("BOX", (0, 0), (-1, -1), 0.5, C_BORDER),
            ("INNERGRID", (0, 0), (-1, -1), 0.5, C_BORDER),
            ("TOPPADDING", (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ])
    )
    elements.append(t_stats)
    elements.append(Spacer(1, 10))

    # Section 1: ML Model Verification & Performance Metrics
    elements.append(Paragraph("1. ML Intrusion Detection Engine Performance", st["h2"]))
    ml_metrics_data = [
        [Paragraph("Metric / Benchmark", st["th"]), Paragraph("Stage 1 (Binary)", st["th"]), Paragraph("Stage 2 (Multiclass)", st["th"])],
        [Paragraph("Algorithm Architecture", st["bold"]), Paragraph("GPU XGBoost (Binary)", st["td"]), Paragraph("GPU XGBoost (33 Attack Classes)", st["td"])],
        [Paragraph("ROC-AUC / Accuracy", st["bold"]), Paragraph("0.9970 (ROC-AUC)", st["td"]), Paragraph("0.8370 (CV Macro F1)", st["td"])],
        [Paragraph("Cross-Validation Stability", st["bold"]), Paragraph("0.9910 ± 0.0001 (5-fold)", st["td"]), Paragraph("Stratified 30 Optuna Trials", st["td"])],
        [Paragraph("Inference Latency", st["bold"]), Paragraph("~0.0057 ms / sample (batch)", st["td"]), Paragraph("< 450 ms end-to-end", st["td"])],
        [Paragraph("Training Dataset", st["bold"]), Paragraph("3,839,370 clean rows", st["td"]), Paragraph("63 merged CSV shards (39 features)", st["td"])],
    ]
    t_ml = Table(ml_metrics_data, colWidths=[2.2 * inch, 2.5 * inch, 2.5 * inch])
    t_ml.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), C_PRIMARY),
            ("BOX", (0, 0), (-1, -1), 0.5, C_BORDER),
            ("INNERGRID", (0, 0), (-1, -1), 0.5, C_BORDER),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, C_BG_HEADER]),
            ("TOPPADDING", (0, 0), (-1, -1), 3),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ])
    )
    elements.append(t_ml)
    elements.append(Spacer(1, 10))

    # Section 2: Recent Incidents Ledger
    elements.append(Paragraph(f"2. Incident Ledger (Last {min(total_incidents, 15)} Records)", st["h2"]))
    ledger_data = [
        [
            Paragraph("ID", st["th"]),
            Paragraph("Timestamp", st["th"]),
            Paragraph("Source IP", st["th"]),
            Paragraph("Attack Vector", st["th"]),
            Paragraph("Risk", st["th"]),
            Paragraph("Confidence", st["th"]),
            Paragraph("Mitigated", st["th"]),
        ]
    ]

    for inc in incidents[:15]:
        ledger_data.append([
            Paragraph(f"#{inc.id}", st["td_mono"]),
            Paragraph(str(inc.timestamp)[:16], st["td"]),
            Paragraph(inc.source_ip or "—", st["td_mono"]),
            Paragraph(inc.attack_type, st["td"]),
            Paragraph(inc.risk_label, st["bold"]),
            Paragraph(f"{inc.confidence * 100:.1f}%", st["td"]),
            Paragraph("YES" if inc.mitigated else "NO", st["bold"] if inc.mitigated else st["td"]),
        ])

    t_ledger = Table(
        ledger_data,
        colWidths=[0.6 * inch, 1.4 * inch, 1.3 * inch, 1.6 * inch, 0.8 * inch, 0.8 * inch, 0.7 * inch],
    )
    t_ledger.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), C_PRIMARY),
            ("BOX", (0, 0), (-1, -1), 0.5, C_BORDER),
            ("INNERGRID", (0, 0), (-1, -1), 0.5, C_BORDER),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, C_BG_HEADER]),
            ("TOPPADDING", (0, 0), (-1, -1), 3),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ])
    )
    elements.append(t_ledger)
    elements.append(Spacer(1, 14))

    # Footer Notice
    elements.append(HRFlowable(width="100%", thickness=0.5, color=C_BORDER, spaceAfter=6))
    elements.append(
        Paragraph(
            "KRONOS SOC Command Center Session Audit · End of Report",
            st["subtitle"],
        )
    )

    doc.build(elements)
    return buffer.getvalue()

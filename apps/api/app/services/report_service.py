"""
Report service - PDF report generation with charts and analytics
"""
from typing import Tuple, Optional
from io import BytesIO
from datetime import datetime
import os
import warnings
warnings.filterwarnings('ignore')

from sqlalchemy import text as sa_text
from sqlalchemy.orm import Session
import pandas as pd


def _get_mpl_and_sns():
    """Lazily import matplotlib and seaborn and set a non-interactive backend.
    This avoids importing matplotlib C-extensions at module import time, which
    can fail under Windows AppLocker policies.
    """
    try:
        import matplotlib
        matplotlib.use('Agg')
        import matplotlib.pyplot as plt
        import seaborn as sns
        return matplotlib, plt, sns
    except Exception as e:
        raise RuntimeError(f"Matplotlib/seaborn no disponibles: {e}")


def _empty_chart(title: str, message: str = "No hay datos disponibles"):
    """Return a clean placeholder chart when a report query returns empty data."""
    _, plt, _ = _get_mpl_and_sns()
    fig, ax = plt.subplots(figsize=(10, 6))
    ax.axis('off')
    ax.set_title(title, fontsize=14, fontweight='bold')
    ax.text(0.5, 0.5, message, ha='center', va='center', fontsize=13, color='#64748b')
    plt.tight_layout()
    return fig

try:
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import letter
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image, PageBreak
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import inch
    from reportlab.lib.enums import TA_CENTER, TA_LEFT
    REPORTLAB_AVAILABLE = True
except ImportError:
    REPORTLAB_AVAILABLE = False

from app.models.models import User, Conversation, Message, Analysis


# ============================================================================
# HELPER FUNCTIONS FOR CHARTS
# ============================================================================

def guardar_grafica_en_bytes(fig) -> bytes:
    """Save a matplotlib figure to bytes"""
    _, plt, _ = _get_mpl_and_sns()
    buffer = BytesIO()
    fig.savefig(buffer, format='png', dpi=100, bbox_inches='tight', facecolor='white')
    buffer.seek(0)
    plt.close(fig)
    return buffer


def crear_grafica_alumnos_por_universidad(df: pd.DataFrame):
    """Chart 1: Students per university"""
    if df is None or df.empty:
        return _empty_chart('Distribución de Alumnos por Universidad')
    _, plt, _ = _get_mpl_and_sns()
    fig, ax = plt.subplots(figsize=(10, 6))
    df_sorted = df.sort_values('total_alumnos', ascending=True)
    bars = ax.barh(df_sorted['universidad'], df_sorted['total_alumnos'], 
                   color='skyblue', edgecolor='navy', linewidth=2)
    ax.set_xlabel('Número de Alumnos', fontsize=12, fontweight='bold')
    ax.set_title('Distribución de Alumnos por Universidad', fontsize=14, fontweight='bold')
    ax.grid(axis='x', alpha=0.3)
    
    for bar, val in zip(bars, df_sorted['total_alumnos']):
        ax.text(val + 0.1, bar.get_y() + bar.get_height()/2, 
                f'{int(val)}', va='center', fontsize=10, fontweight='bold')
    
    plt.tight_layout()
    return fig


def crear_grafica_analisis_por_universidad(df: pd.DataFrame):
    """Chart 2: Analyses per university"""
    if df is None or df.empty:
        return _empty_chart('Total de Análisis por Universidad')
    _, plt, _ = _get_mpl_and_sns()
    fig, ax = plt.subplots(figsize=(10, 6))
    df_sorted = df.sort_values('total_analisis', ascending=True)
    bars = ax.barh(df_sorted['universidad'], df_sorted['total_analisis'], 
                   color='lightcoral', edgecolor='darkred', linewidth=2)
    ax.set_xlabel('Número de Análisis', fontsize=12, fontweight='bold')
    ax.set_title('Total de Análisis por Universidad', fontsize=14, fontweight='bold')
    ax.grid(axis='x', alpha=0.3)
    
    for bar, val in zip(bars, df_sorted['total_analisis']):
        ax.text(val + 0.1, bar.get_y() + bar.get_height()/2, 
                f'{int(val)}', va='center', fontsize=10, fontweight='bold')
    
    plt.tight_layout()
    return fig


def crear_grafica_top_alumnos(df_alumnos: pd.DataFrame, metrica='total_analisis', 
                               titulo='Top Alumnos', color='teal'):
    """Chart 3: Top students"""
    if df_alumnos is None or df_alumnos.empty:
        return _empty_chart(titulo)
    _, plt, _ = _get_mpl_and_sns()
    fig, ax = plt.subplots(figsize=(10, 6))
    top = df_alumnos.nlargest(10, metrica)[['username', metrica]]
    bars = ax.barh(range(len(top)), top[metrica], color=color, edgecolor='darkcyan', linewidth=2)
    ax.set_yticks(range(len(top)))
    ax.set_yticklabels(top['username'])
    ax.set_xlabel('Cantidad', fontsize=12, fontweight='bold')
    ax.set_title(titulo, fontsize=14, fontweight='bold')
    ax.grid(axis='x', alpha=0.3)
    ax.invert_yaxis()
    
    for i, (bar, val) in enumerate(zip(bars, top[metrica])):
        ax.text(val + 0.1, bar.get_y() + bar.get_height()/2, 
                f'{int(val)}', va='center', fontsize=10, fontweight='bold')
    
    plt.tight_layout()
    return fig


def crear_grafica_premisas_vs_conclusiones(df_alumnos: pd.DataFrame):
    """Chart 4: Premises vs Conclusions scatter"""
    if df_alumnos is None or df_alumnos.empty:
        return _empty_chart('Relación entre Premisas y Conclusiones por Alumno')
    _, plt, _ = _get_mpl_and_sns()
    alumnos_con_datos = df_alumnos[(df_alumnos['total_premisas'] > 0) |
                                    (df_alumnos['total_conclusiones'] > 0)]
    if alumnos_con_datos.empty:
        return _empty_chart('Relación entre Premisas y Conclusiones por Alumno')
    fig, ax = plt.subplots(figsize=(10, 6))
    
    scatter = ax.scatter(alumnos_con_datos['total_premisas'], 
                        alumnos_con_datos['total_conclusiones'], 
                        alpha=0.6, s=100, c=range(len(alumnos_con_datos)), cmap='viridis')
    ax.set_xlabel('Total de Premisas', fontsize=12, fontweight='bold')
    ax.set_ylabel('Total de Conclusiones', fontsize=12, fontweight='bold')
    ax.set_title('Relación entre Premisas y Conclusiones por Alumno', fontsize=14, fontweight='bold')
    ax.grid(True, alpha=0.3)
    
    max_val = max(alumnos_con_datos['total_premisas'].max(), 
                  alumnos_con_datos['total_conclusiones'].max())
    ax.plot([0, max_val], [0, max_val], 'r--', alpha=0.5, label='Referencia (1:1)', linewidth=2)
    ax.legend()
    
    plt.colorbar(scatter, label='Alumnos')
    plt.tight_layout()
    return fig


def crear_grafica_evolucion_temporal(df_temporal: pd.DataFrame):
    """Chart 5: Temporal evolution of activity"""
    _, plt, _ = _get_mpl_and_sns()
    fig, axes = plt.subplots(2, 2, figsize=(12, 10))

    if df_temporal is None or df_temporal.empty:
        for ax in axes.flat:
            ax.axis('off')
        fig.text(0.5, 0.5, 'No hay datos temporales disponibles', ha='center', va='center', fontsize=14)
        plt.tight_layout()
        return fig

    df_temporal = df_temporal.copy()
    df_temporal['fecha'] = pd.to_datetime(df_temporal['fecha'])
    df_temporal = df_temporal.sort_values('fecha')

    axes[0, 0].plot(df_temporal['fecha'], df_temporal['analisis_dia'], 'o-', color='steelblue', linewidth=2, markersize=6)
    axes[0, 0].set_xlabel('Fecha', fontsize=10)
    axes[0, 0].set_ylabel('Número de Análisis', fontsize=10)
    axes[0, 0].set_title('Análisis por Día', fontsize=12, fontweight='bold')
    axes[0, 0].tick_params(axis='x', rotation=45)
    axes[0, 0].grid(True, alpha=0.3)

    axes[0, 1].plot(df_temporal['fecha'], df_temporal['premisas_dia'], 'o-', label='Premisas', color='coral', linewidth=2)
    axes[0, 1].plot(df_temporal['fecha'], df_temporal['conclusiones_dia'], 's-', label='Conclusiones', color='teal', linewidth=2)
    axes[0, 1].set_xlabel('Fecha', fontsize=10)
    axes[0, 1].set_ylabel('Cantidad', fontsize=10)
    axes[0, 1].set_title('Premisas y Conclusiones por Día', fontsize=12, fontweight='bold')
    axes[0, 1].legend()
    axes[0, 1].tick_params(axis='x', rotation=45)
    axes[0, 1].grid(True, alpha=0.3)

    axes[1, 0].bar(df_temporal['fecha'], df_temporal['alumnos_activos'], color='lightgreen', edgecolor='darkgreen', linewidth=1)
    axes[1, 0].set_xlabel('Fecha', fontsize=10)
    axes[1, 0].set_ylabel('Alumnos Activos', fontsize=10)
    axes[1, 0].set_title('Alumnos Activos por Día', fontsize=12, fontweight='bold')
    axes[1, 0].tick_params(axis='x', rotation=45)
    axes[1, 0].grid(axis='y', alpha=0.3)

    ratio = df_temporal['premisas_dia'] / df_temporal['conclusiones_dia'].replace(0, 1)
    axes[1, 1].plot(df_temporal['fecha'], ratio, 'D-', color='purple', linewidth=2, markersize=6)
    axes[1, 1].axhline(y=1, color='red', linestyle='--', alpha=0.7, label='Ratio equilibrado (1:1)')
    axes[1, 1].set_xlabel('Fecha', fontsize=10)
    axes[1, 1].set_ylabel('Ratio Premisas/Conclusiones', fontsize=10)
    axes[1, 1].set_title('Balance Premisas vs Conclusiones', fontsize=12, fontweight='bold')
    axes[1, 1].legend()
    axes[1, 1].tick_params(axis='x', rotation=45)
    axes[1, 1].grid(True, alpha=0.3)

    plt.tight_layout()
    return fig


def crear_grafica_distribucion_carreras(df_carreras: pd.DataFrame):
    """Chart 6: Distribution by major"""
    if df_carreras is None or df_carreras.empty:
        return _empty_chart('Distribución de Alumnos por Carrera')
    _, plt, _ = _get_mpl_and_sns()
    fig, ax = plt.subplots(figsize=(10, 6))
    df_sorted = df_carreras.sort_values('total_alumnos', ascending=True)
    bars = ax.barh(df_sorted['carrera'], df_sorted['total_alumnos'], 
                   color='mediumpurple', edgecolor='indigo', linewidth=2)
    ax.set_xlabel('Número de Alumnos', fontsize=12, fontweight='bold')
    ax.set_title('Distribución de Alumnos por Carrera', fontsize=14, fontweight='bold')
    ax.grid(axis='x', alpha=0.3)
    
    for bar, val in zip(bars, df_sorted['total_alumnos']):
        ax.text(val + 0.1, bar.get_y() + bar.get_height()/2, 
                f'{int(val)}', va='center', fontsize=10, fontweight='bold')
    
    plt.tight_layout()
    return fig


# ============================================================================
# DATA EXTRACTION FUNCTIONS
# ============================================================================

def _query_to_df(db: Session, query: str) -> pd.DataFrame:
    """Execute a SQL query via SQLAlchemy Session and return a DataFrame safely."""
    result = db.execute(sa_text(query))
    rows = result.mappings().all()
    if not rows:
        return pd.DataFrame(columns=list(result.keys()))
    return pd.DataFrame(rows)

def obtener_datos_universidades(db: Session) -> pd.DataFrame:
    """Extract university statistics"""
    query = """
    SELECT 
        u.universidad,
        COUNT(DISTINCT u.id) as total_alumnos,
        COUNT(DISTINCT c.id) as total_conversaciones,
        COUNT(DISTINCT m.id) as total_mensajes,
        COUNT(DISTINCT a.id) as total_analisis
    FROM users u
    LEFT JOIN conversations c ON u.id = c.user_id AND NOT c.is_deleted
    LEFT JOIN messages m ON c.id = m.conversation_id
    LEFT JOIN analyses a ON m.id = a.message_id
    WHERE u.universidad IS NOT NULL AND u.universidad != ''
    GROUP BY u.universidad
    ORDER BY total_alumnos DESC
    """
    return _query_to_df(db, query)


def obtener_datos_alumnos(db: Session) -> pd.DataFrame:
    """Extract student statistics"""
    query = """
    SELECT 
        u.id,
        u.username,
        u.full_name,
        u.universidad,
        u.carrera,
        u.semestre,
        COUNT(DISTINCT c.id) as conversaciones,
        COUNT(DISTINCT a.id) as total_analisis,
        COALESCE(SUM(a.total_premises), 0) as total_premisas,
        COALESCE(SUM(a.total_conclusions), 0) as total_conclusiones,
        COALESCE(AVG(a.total_premises), 0) as promedio_premisas_por_analisis,
        COALESCE(AVG(a.total_conclusions), 0) as promedio_conclusiones_por_analisis,
        MAX(m.created_at) as ultimo_mensaje
    FROM users u
    LEFT JOIN conversations c ON u.id = c.user_id AND NOT c.is_deleted
    LEFT JOIN messages m ON c.id = m.conversation_id
    LEFT JOIN analyses a ON m.id = a.message_id
    WHERE u.username IS NOT NULL
    GROUP BY u.id
    ORDER BY total_analisis DESC
    """
    return _query_to_df(db, query)


def obtener_datos_carreras(db: Session) -> pd.DataFrame:
    """Extract major distribution"""
    query = """
    SELECT 
        carrera,
        COUNT(DISTINCT id) as total_alumnos
    FROM users
    WHERE carrera IS NOT NULL AND carrera != ''
    GROUP BY carrera
    ORDER BY total_alumnos DESC
    """
    return _query_to_df(db, query)


def obtener_datos_globales(db: Session) -> pd.DataFrame:
    """Extract global metrics"""
    query = """
    SELECT 
        COUNT(DISTINCT u.id) as total_usuarios,
        COUNT(DISTINCT CASE WHEN u.universidad IS NOT NULL AND u.universidad != '' THEN u.id END) as alumnos_con_universidad,
        COUNT(DISTINCT c.id) as total_conversaciones,
        COUNT(DISTINCT m.id) as total_mensajes,
        COUNT(DISTINCT a.id) as total_analisis,
        COALESCE(SUM(a.total_premises), 0) as suma_total_premisas,
        COALESCE(SUM(a.total_conclusions), 0) as suma_total_conclusiones,
        COUNT(DISTINCT ac.id) as total_componentes_argumentativos,
        COALESCE(AVG(a.total_premises), 0) as promedio_premisas_por_analisis,
        COALESCE(AVG(a.total_conclusions), 0) as promedio_conclusiones_por_analisis
    FROM users u
    LEFT JOIN conversations c ON u.id = c.user_id AND NOT c.is_deleted
    LEFT JOIN messages m ON c.id = m.conversation_id
    LEFT JOIN analyses a ON m.id = a.message_id
    LEFT JOIN argument_components ac ON a.id = ac.analysis_id
    """
    return _query_to_df(db, query)


def obtener_datos_calidad(db: Session) -> pd.DataFrame:
    """Extract quality metrics by university"""
    query = """
    SELECT 
        u.universidad,
        COUNT(DISTINCT u.id) as alumnos,
        SUM(a.total_premises) as total_premisas,
        SUM(a.total_conclusions) as total_conclusiones,
        AVG(CASE WHEN a.total_premises > 0 THEN a.total_conclusions ELSE NULL END) as ratio_conclusiones_premisas,
        AVG(a.total_premises + a.total_conclusions) as promedio_componentes_por_analisis
    FROM users u
    JOIN conversations c ON u.id = c.user_id AND NOT c.is_deleted
    JOIN messages m ON c.id = m.conversation_id
    JOIN analyses a ON m.id = a.message_id
    WHERE u.universidad IS NOT NULL AND u.universidad != ''
    GROUP BY u.universidad
    ORDER BY promedio_componentes_por_analisis DESC
    """
    return _query_to_df(db, query)


def obtener_datos_temporales(db: Session, days: int = 30) -> pd.DataFrame:
    """Extract temporal activity data"""
    query = f"""
    SELECT 
        DATE(a.created_at) as fecha,
        COUNT(DISTINCT a.id) as analisis_dia,
        SUM(a.total_premises) as premisas_dia,
        SUM(a.total_conclusions) as conclusiones_dia,
        COUNT(DISTINCT m.conversation_id) as conversaciones_activas,
        COUNT(DISTINCT c.user_id) as alumnos_activos
    FROM analyses a
    JOIN messages m ON a.message_id = m.id
    JOIN conversations c ON m.conversation_id = c.id
    WHERE a.created_at IS NOT NULL AND NOT c.is_deleted
    GROUP BY DATE(a.created_at)
    ORDER BY fecha DESC
    LIMIT {days}
    """
    return _query_to_df(db, query)


# ============================================================================
# PDF GENERATION FUNCTION
# ============================================================================

def generar_pdf_reporte(df_global: pd.DataFrame, df_universidades: pd.DataFrame, 
                        df_alumnos: pd.DataFrame, df_carreras: pd.DataFrame,
                        graficas: dict) -> bytes:
    """Generate complete PDF report with all charts and data"""
    
    if not REPORTLAB_AVAILABLE:
        raise RuntimeError("ReportLab no está instalado. Instala con: pip install reportlab")
    
    # Create PDF in memory
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=letter,
                           rightMargin=72, leftMargin=72,
                           topMargin=72, bottomMargin=72)
    
    # Styles
    styles = getSampleStyleSheet()
    titulo_style = ParagraphStyle(
        'Titulo',
        parent=styles['Heading1'],
        fontSize=24,
        textColor=colors.HexColor('#2c3e50'),
        alignment=TA_CENTER,
        spaceAfter=30
    )
    
    subtitulo_style = ParagraphStyle(
        'Subtitulo',
        parent=styles['Heading2'],
        fontSize=16,
        textColor=colors.HexColor('#34495e'),
        spaceAfter=20
    )
    
    normal_style = ParagraphStyle(
        'Normal',
        parent=styles['Normal'],
        fontSize=10,
        spaceAfter=10
    )
    
    # Build PDF elements
    elementos = []
    fecha_reporte = datetime.now().strftime("%d/%m/%Y %H:%M")
    
    # Cover page
    elementos.append(Paragraph("Sistema de Análisis de Argumentos (Silogia)", titulo_style))
    elementos.append(Spacer(1, 0.5*inch))
    elementos.append(Paragraph("Reporte de Avance de Alumnos", titulo_style))
    elementos.append(Spacer(1, 1*inch))
    elementos.append(Paragraph(f"Fecha de generación: {fecha_reporte}", normal_style))
    elementos.append(PageBreak())
    
    # Executive summary
    elementos.append(Paragraph("Resumen Ejecutivo", subtitulo_style))
    
    metricas_data = [
        ['Métrica', 'Valor'],
        ['Total Usuarios', str(int(df_global['total_usuarios'].values[0]))],
        ['Usuarios con Universidad', str(int(df_global['alumnos_con_universidad'].values[0]))],
        ['Total Conversaciones', str(int(df_global['total_conversaciones'].values[0]))],
        ['Total Mensajes', str(int(df_global['total_mensajes'].values[0]))],
        ['Total Análisis', str(int(df_global['total_analisis'].values[0]))],
        ['Total Premisas', str(int(df_global['suma_total_premisas'].values[0]))],
        ['Total Conclusiones', str(int(df_global['suma_total_conclusiones'].values[0]))],
        ['Componentes Argumentativos', str(int(df_global['total_componentes_argumentativos'].values[0]))],
        ['Promedio Premisas/Análisis', f"{df_global['promedio_premisas_por_analisis'].values[0]:.2f}"],
        ['Promedio Conclusiones/Análisis', f"{df_global['promedio_conclusiones_por_analisis'].values[0]:.2f}"]
    ]
    
    tabla_metricas = Table(metricas_data, colWidths=[3*inch, 2*inch])
    tabla_metricas.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#2c3e50')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 12),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
        ('BACKGROUND', (0, 1), (-1, -1), colors.beige),
        ('GRID', (0, 0), (-1, -1), 1, colors.grey),
        ('FONTSIZE', (0, 1), (-1, -1), 10),
    ]))
    
    elementos.append(tabla_metricas)
    elementos.append(Spacer(1, 0.5*inch))
    
    # Chart 1: Students by university
    elementos.append(PageBreak())
    elementos.append(Paragraph("Distribución de Alumnos por Universidad", subtitulo_style))
    img = Image(graficas['alumnos_por_universidad'], width=6*inch, height=4*inch)
    elementos.append(img)
    
    # University table
    elementos.append(Spacer(1, 0.3*inch))
    uni_data = [['Universidad', 'Alumnos', 'Conversaciones', 'Mensajes', 'Análisis']]
    for _, row in df_universidades.head(10).iterrows():
        uni_data.append([
            str(row['universidad'])[:30],
            str(int(row['total_alumnos'])),
            str(int(row['total_conversaciones'])),
            str(int(row['total_mensajes'])),
            str(int(row['total_analisis']))
        ])
    
    tabla_uni = Table(uni_data, colWidths=[2.5*inch, 0.8*inch, 1*inch, 0.8*inch, 0.8*inch])
    tabla_uni.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#34495e')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 10),
        ('GRID', (0, 0), (-1, -1), 1, colors.grey),
        ('FONTSIZE', (0, 1), (-1, -1), 9),
    ]))
    elementos.append(tabla_uni)
    
    # Chart 2: Analyses by university
    elementos.append(PageBreak())
    elementos.append(Paragraph("Total de Análisis por Universidad", subtitulo_style))
    img = Image(graficas['analisis_por_universidad'], width=6*inch, height=4*inch)
    elementos.append(img)
    
    # Chart 3: Top students
    elementos.append(PageBreak())
    elementos.append(Paragraph("Top 10: Alumnos Más Activos", subtitulo_style))
    img = Image(graficas['top_analisis'], width=6*inch, height=4*inch)
    elementos.append(img)
    elementos.append(Spacer(1, 0.3*inch))
    
    img = Image(graficas['top_premisas'], width=6*inch, height=4*inch)
    elementos.append(img)
    
    # Top students table
    elementos.append(Spacer(1, 0.3*inch))
    top_data = [['Usuario', 'Universidad', 'Análisis', 'Premisas', 'Conclusiones']]
    for _, row in df_alumnos.head(15).iterrows():
        top_data.append([
            str(row['username'])[:20],
            str(row['universidad'])[:25] if row['universidad'] else 'N/A',
            str(int(row['total_analisis'])),
            str(int(row['total_premisas'])),
            str(int(row['total_conclusiones']))
        ])
    
    tabla_top = Table(top_data, colWidths=[1.2*inch, 1.5*inch, 0.8*inch, 0.8*inch, 0.8*inch])
    tabla_top.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#e74c3c')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 10),
        ('GRID', (0, 0), (-1, -1), 1, colors.grey),
        ('FONTSIZE', (0, 1), (-1, -1), 8),
    ]))
    elementos.append(tabla_top)
    
    # Chart 4: Quality analysis
    elementos.append(PageBreak())
    elementos.append(Paragraph("Calidad de los Análisis", subtitulo_style))
    img = Image(graficas['premisas_vs_conclusiones'], width=6*inch, height=4*inch)
    elementos.append(img)
    
    # Chart 5: Temporal evolution
    elementos.append(PageBreak())
    elementos.append(Paragraph("Evolución Temporal de la Actividad", subtitulo_style))
    img = Image(graficas['evolucion_temporal'], width=6*inch, height=5*inch)
    elementos.append(img)

    # Chart 6: Distribution by major
    elementos.append(PageBreak())
    elementos.append(Paragraph("Distribución por Carrera", subtitulo_style))
    img = Image(graficas['distribucion_carreras'], width=6*inch, height=4*inch)
    elementos.append(img)
    
    # Build PDF
    doc.build(elementos)
    buffer.seek(0)
    return buffer.getvalue()


# ============================================================================
# PUBLIC API FUNCTION
# ============================================================================

def generate_student_report_pdf(db: Session) -> Tuple[bytes, str, str]:
    """
    Generate PDF report with student analytics
    Returns: (pdf_bytes, content_type, filename)
    """
    # Extract data
    df_global = obtener_datos_globales(db)
    df_universidades = obtener_datos_universidades(db)
    df_alumnos = obtener_datos_alumnos(db)
    df_carreras = obtener_datos_carreras(db)
    df_temporales = obtener_datos_temporales(db, days=30)
    
    # Generate charts as image buffers
    graficas = {}
    
    fig = crear_grafica_alumnos_por_universidad(df_universidades)
    graficas['alumnos_por_universidad'] = guardar_grafica_en_bytes(fig)
    
    fig = crear_grafica_analisis_por_universidad(df_universidades)
    graficas['analisis_por_universidad'] = guardar_grafica_en_bytes(fig)
    
    fig = crear_grafica_top_alumnos(df_alumnos, 'total_analisis', 'Top 10: Alumnos con Más Análisis', 'teal')
    graficas['top_analisis'] = guardar_grafica_en_bytes(fig)
    
    fig = crear_grafica_top_alumnos(df_alumnos, 'total_premisas', 'Top 10: Alumnos con Más Premisas', 'coral')
    graficas['top_premisas'] = guardar_grafica_en_bytes(fig)
    
    fig = crear_grafica_premisas_vs_conclusiones(df_alumnos)
    graficas['premisas_vs_conclusiones'] = guardar_grafica_en_bytes(fig)

    fig = crear_grafica_evolucion_temporal(df_temporales)
    graficas['evolucion_temporal'] = guardar_grafica_en_bytes(fig)
    
    fig = crear_grafica_distribucion_carreras(df_carreras)
    graficas['distribucion_carreras'] = guardar_grafica_en_bytes(fig)
    
    # Generate PDF
    pdf_bytes = generar_pdf_reporte(df_global, df_universidades, df_alumnos, df_carreras, graficas)
    
    filename = f"reporte_alumnos_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"
    
    return (pdf_bytes, "application/pdf", filename)


def generate_student_report_excel(db: Session) -> Tuple[bytes, str, str]:
    """
    Generate Excel report with student analytics (multiple sheets)
    Returns: (excel_bytes, content_type, filename)
    """
    # Extract all data
    df_global = obtener_datos_globales(db)
    df_universidades = obtener_datos_universidades(db)
    df_alumnos = obtener_datos_alumnos(db)
    df_carreras = obtener_datos_carreras(db)
    df_calidad = obtener_datos_calidad(db)
    df_temporales = obtener_datos_temporales(db, days=30)
    
    # Create Excel in memory
    buffer = BytesIO()
    
    try:
        import openpyxl
        from openpyxl.styles import Font, PatternFill, Alignment
        from openpyxl.utils import get_column_letter
    except ImportError:
        raise RuntimeError("openpyxl no está instalado. Instala con: pip install openpyxl")
    
    with pd.ExcelWriter(buffer, engine='openpyxl') as writer:
        # Sheet 1: Métricas Globales
        df_global.T.to_excel(writer, sheet_name='Metricas_Globales', header=False)
        
        # Sheet 2: Por Universidad
        df_universidades.to_excel(writer, sheet_name='Por_Universidad', index=False)
        
        # Sheet 3: Por Alumno
        df_alumnos.to_excel(writer, sheet_name='Por_Alumno', index=False)
        
        # Sheet 4: Por Carrera
        df_carreras.to_excel(writer, sheet_name='Por_Carrera', index=False)
        
        # Sheet 5: Calidad de Análisis
        df_calidad.to_excel(writer, sheet_name='Calidad_Analisis', index=False)
        
        # Sheet 6: Evolución Temporal
        df_temporales.to_excel(writer, sheet_name='Evolucion_Temporal', index=False)
    
    buffer.seek(0)
    excel_bytes = buffer.getvalue()
    
    filename = f"reporte_alumnos_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
    
    return (excel_bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", filename)

import sqlite3
from flask import Flask, request, jsonify
from flask_cors import CORS
import os

app = Flask(__name__)
# Permitir cualquier origen (Docker, archivo local, localhost, etc.)
CORS(app, resources={r"/api/*": {"origins": "*"}})

DB_PATH = os.path.join(os.path.dirname(__file__), 'botica.db')

def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Tabla de Usuarios
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS usuarios (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            oro INTEGER DEFAULT 100
        )
    ''')
    
    # Tabla de Productos
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS productos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            vendedor_id INTEGER,
            nombre TEXT NOT NULL,
            descripcion TEXT,
            precio INTEGER NOT NULL,
            imagen TEXT,
            FOREIGN KEY (vendedor_id) REFERENCES usuarios (id)
        )
    ''')
    
    # Tabla de Compras
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS compras (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            comprador_id INTEGER,
            producto_id INTEGER,
            fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (comprador_id) REFERENCES usuarios (id),
            FOREIGN KEY (producto_id) REFERENCES productos (id)
        )
    ''')
    
    # Insertar algunos productos iniciales si la tabla está vacía
    cursor.execute('SELECT COUNT(*) FROM productos')
    if cursor.fetchone()[0] == 0:
        productos_iniciales = [
            (1, 'Poción de Vida', 'Recupera 50 HP instantáneamente.', 25, 'pocion_vida.png'),
            (1, 'Espada de Hierro', 'Una espada básica pero confiable.', 50, 'espada.png'),
            (1, 'Pergamino de Teletransporte', 'Te lleva a la ciudad más cercana.', 75, 'pergamino.py')
        ]
        cursor.executemany('INSERT INTO productos (vendedor_id, nombre, descripcion, precio, imagen) VALUES (?, ?, ?, ?, ?)', productos_iniciales)
    
    conn.commit()
    conn.close()

@app.route('/api/ping', methods=['GET'])
def ping():
    return jsonify({"status": "ok", "message": "¡La Botica está abierta!"})

@app.route('/api/register', methods=['POST'])
def register():
    data = request.json
    username = data.get('username')
    password = data.get('password')
    
    if not username or not password:
        return jsonify({"error": "Faltan datos"}), 400
    
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        # VULNERABILIDAD INTENCIONAL: Inyección SQL (hardcoded string formatting)
        # Requisito Hackathon: Guardar contraseñas hash? No, aquí las dejamos en texto plano para que el usuario aprenda.
        query = f"INSERT INTO usuarios (username, password) VALUES ('{username}', '{password}')"
        cursor.execute(query)
        conn.commit()
        return jsonify({"message": "Usuario registrado con éxito"}), 201
    except sqlite3.IntegrityError:
        return jsonify({"error": "El aventurero ya existe"}), 400
    finally:
        conn.close()

@app.route('/api/login', methods=['POST'])
def login():
    data = request.json
    username = data.get('username')
    password = data.get('password')
    
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # VULNERABILIDAD INTENCIONAL: Inyección SQL brutal
    # Esto permite loguearse como cualquiera con: admin' --
    query = f"SELECT * FROM usuarios WHERE username = '{username}' AND password = '{password}'"
    print(f"Ejecutando: {query}") # Para depuración en los logs de Docker
    
    user = cursor.execute(query).fetchone()
    conn.close()
    
    if user:
        return jsonify({
            "message": "Bienvenido a la botica",
            "user": {
                "id": user['id'],
                "username": user['username'],
                "oro": user['oro']
            }
        }), 200
    else:
        return jsonify({"error": "Credenciales inválidas"}), 401

@app.route('/api/productos', methods=['GET'])
def get_productos():
    conn = get_db_connection()
    productos = conn.execute('SELECT * FROM productos').fetchall()
    conn.close()
    return jsonify([dict(p) for p in productos])

@app.route('/api/comprar', methods=['POST'])
def comprar():
    data = request.json
    user_id = data.get('user_id')
    producto_id = data.get('producto_id')
    
    if not user_id or not producto_id:
        return jsonify({"error": "Datos incompletos"}), 400
        
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Obtener el aventurero y el producto
    user = cursor.execute('SELECT * FROM usuarios WHERE id = ?', (user_id,)).fetchone()
    producto = cursor.execute('SELECT * FROM productos WHERE id = ?', (producto_id,)).fetchone()
    
    if not user:
        return jsonify({"error": "Aventurero no encontrado"}), 404
    if not producto:
        return jsonify({"error": "Producto no encontrado"}), 404
        
    # VALIDACIÓN DE SALDO (Lo que el mentor quería que practicáramos)
    if user['oro'] < producto['precio']:
        return jsonify({"error": "¡No tienes suficiente oro! Ve a derrotar algunos slimes."}), 400
        
    try:
        # Descontar oro
        nuevo_oro = user['oro'] - producto['precio']
        cursor.execute('UPDATE usuarios SET oro = ? WHERE id = ?', (nuevo_oro, user_id))
        
        # Registrar compra
        cursor.execute('INSERT INTO compras (comprador_id, producto_id) VALUES (?, ?)', (user_id, producto_id))
        
        conn.commit()
        return jsonify({
            "message": f"¡Has comprado {producto['nombre']}!",
            "nuevo_oro": nuevo_oro
        }), 200
    except Exception as e:
        conn.rollback()
        return jsonify({"error": "Fallo en la transacción mágica"}), 500
    finally:
        conn.close()

@app.route('/api/mis-compras/<int:user_id>', methods=['GET'])
def get_mis_compras(user_id):
    conn = get_db_connection()
    # Unir con la tabla productos para ver qué hemos comprado
    query = '''
        SELECT p.nombre, p.precio, c.fecha 
        FROM compras c 
        JOIN productos p ON c.producto_id = p.id 
        WHERE c.comprador_id = ?
        ORDER BY c.fecha DESC
    '''
    compras = conn.execute(query, (user_id,)).fetchall()
    conn.close()
    return jsonify([dict(c) for c in compras])

@app.route('/api/vender', methods=['POST'])
def vender_producto():
    data = request.json
    vendedor_id = data.get('vendedor_id')
    nombre = data.get('nombre')
    descripcion = data.get('descripcion')
    precio = data.get('precio')
    
    if not all([vendedor_id, nombre, precio]):
        return jsonify({"error": "Faltan datos del objeto mágico"}), 400
        
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            'INSERT INTO productos (vendedor_id, nombre, descripcion, precio, imagen) VALUES (?, ?, ?, ?, ?)',
            (vendedor_id, nombre, descripcion, precio, 'pocion_generica.png')
        )
        conn.commit()
        return jsonify({"message": "¡Objeto puesto a la venta!"}), 201
    except Exception as e:
        return jsonify({"error": "Error al tasar el objeto"}), 500
    finally:
        conn.close()

if __name__ == '__main__':
    init_db()
    app.run(host='0.0.0.0', port=5000, debug=True)

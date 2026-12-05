<?php
header('Content-Type: application/json');
require 'db.php';

$action = $_GET['action'] ?? '';

if ($action === 'get_products') {
    $stmt = $pdo->query("SELECT * FROM products ORDER BY id DESC");
    echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
    exit;
}

if ($action === 'add_product' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);
    $stmt = $pdo->prepare("INSERT INTO products (name, description, price, category, stock, image_url) VALUES (?, ?, ?, ?, ?, ?)");
    $stmt->execute([
        $data['name'],
        $data['description'],
        $data['price'],
        $data['category'],
        $data['stock'],
        $data['image_url']
    ]);
    echo json_encode(['success' => true]);
    exit;
}

if ($action === 'delete_product' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);
    $stmt = $pdo->prepare("DELETE FROM products WHERE id = ?");
    $stmt->execute([$data['id']]);
    echo json_encode(['success' => true]);
    exit;
}

if ($action === 'checkout' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);
    $cart = $data['cart'];

    try {
        $pdo->beginTransaction();

        foreach ($cart as $item) {
            $stmt = $pdo->prepare("SELECT stock, name FROM products WHERE id = ? FOR UPDATE");
            $stmt->execute([$item['id']]);
            $product = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$product || $product['stock'] < $item['quantity']) {
                throw new Exception("Insufficient stock for " . ($product['name'] ?? 'item'));
            }

            $update = $pdo->prepare("UPDATE products SET stock = stock - ? WHERE id = ?");
            $update->execute([$item['quantity'], $item['id']]);
        }

        $orderStmt = $pdo->prepare("INSERT INTO orders (customer_name, customer_email, order_details, total_amount) VALUES (?, ?, ?, ?)");
        $orderStmt->execute([
            $data['customer_name'],
            $data['customer_email'],
            $data['order_summary'],
            $data['total']
        ]);

        $pdo->commit();
        echo json_encode(['success' => true]);
    } catch (Exception $e) {
        $pdo->rollBack();
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => $e->getMessage()]);
    }
    exit;
}
?>
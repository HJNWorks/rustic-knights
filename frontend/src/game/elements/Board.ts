import * as BABYLON from '@babylonjs/core';
import { Scene, AbstractMesh } from '@babylonjs/core';

import { Square } from './Square';
import { Piece, createPiece } from './Piece';
import {
  Position,
  ChessColor,
  ChessPieceType,
  SquareHighlightState,
  PlayedMoveFlags,
} from '../../types/chess';
import { BOARD_SIZE, SQUARE_SIZE, BOARD_OFFSET, COLORS } from '../../util/constants';
import {
  animateMeshTo,
  animateRotationTo,
  animateScaleTo,
  delayFrames,
  MOVE_ANIMATION_FRAMES,
} from '../rendering/tween';
import { THEMES, type PieceSetId, type SceneTheme } from '../appearance';
import { createSetMaterial } from '../meshes/materials';
import {
  buildEnvironment,
  disposeEnvironment,
  TRAY_PIECE_SCALE,
  TRAY_SURFACE_Y,
  traySlotPosition,
} from './Environment';

type GraveRow = 'pawn' | 'officer';
const START_COUNTS: Record<ChessPieceType, number> = {
  pawn: 8,
  rook: 2,
  knight: 2,
  bishop: 2,
  queen: 1,
  king: 1,
};
const OFFICER_ORDER: ChessPieceType[] = ['rook', 'knight', 'bishop', 'queen'];

interface LabelTile {
  text: string;
  material: BABYLON.StandardMaterial;
  texture: BABYLON.DynamicTexture;
}

export class Board {
  private squares: Map<string, Square> = new Map();
  private scene: Scene;
  private piecesByType: Map<ChessPieceType, Map<string, Piece>> = new Map();
  private materials: Map<string, BABYLON.StandardMaterial> = new Map();
  private highlightedSquares: Square[] = [];
  private theme: SceneTheme = THEMES['rustic-table'];
  private environment: BABYLON.Mesh[] = [];
  private labelTiles: LabelTile[] = [];
  private pieceSet: PieceSetId = 'rustic';
  /** Captured pieces, keyed by the capturer whose tray they stand on. */
  private graveyard: Record<ChessColor, Record<GraveRow, Piece[]>> = {
    white: { pawn: [], officer: [] },
    black: { pawn: [], officer: [] },
  };

  // TODO: export to types?
  private savedState: {
    pieces: {
      position: Position;
      type: ChessPieceType;
      isWhite: boolean;
      meshPosition: BABYLON.Vector3;
    }[];
    currentTurn: 'white' | 'black';
    moveHistory: any[];
  } | null = null;

  constructor(
    scene: Scene,
    squares?: Map<string, Square>,
    theme?: SceneTheme,
    pieceSet: PieceSetId = 'rustic'
  ) {
    this.scene = scene;
    this.squares = squares || new Map();
    this.pieceSet = pieceSet;
    if (theme) {
      this.theme = theme;
    }

    if (this.squares.size === 0) {
      this.createVisualBoard();
      this.createPieceMaterials();
    } else {
      console.log('Using pre-initialized squares map with size:', this.squares.size);
    }
  }

  private createVisualBoard(): void {
    // Create board squares
    for (let x = 0; x < BOARD_SIZE; x++) {
      for (let z = 0; z < BOARD_SIZE; z++) {
        const name = `square_${x}_${z}`;
        const square = BABYLON.MeshBuilder.CreateBox(
          name,
          { width: SQUARE_SIZE, height: 0.3, depth: SQUARE_SIZE },
          this.scene
        );
        const squareObj = new Square(square, name);
        const key = `${x},${z}`;
        this.squares.set(key, squareObj);
        square.position.x = x - BOARD_OFFSET + SQUARE_SIZE / 2;
        square.position.y = 0.15; // Center the square vertically
        square.position.z = z - BOARD_OFFSET + SQUARE_SIZE / 2;
        const defaultMaterial = new BABYLON.StandardMaterial(
          `square_material_${x}_${z}`,
          this.scene
        );
        defaultMaterial.diffuseColor = this.squareColor(x, z);
        square.material = defaultMaterial;
        square.actionManager = new BABYLON.ActionManager(this.scene);
        square.actionManager.registerAction(
          new BABYLON.ExecuteCodeAction(BABYLON.ActionManager.OnPointerOverTrigger, () => {
            const squareObj = this.squares.get(`${x},${z}`);
            if (squareObj && squareObj.getHighlightState() === SquareHighlightState.DEFAULT) {
              squareObj.setHighlightState(SquareHighlightState.HOVER);
            }
          })
        );
        square.actionManager.registerAction(
          new BABYLON.ExecuteCodeAction(BABYLON.ActionManager.OnPointerOutTrigger, () => {
            const squareObj = this.squares.get(`${x},${z}`);
            if (squareObj && squareObj.getHighlightState() === SquareHighlightState.HOVER) {
              squareObj.setHighlightState(SquareHighlightState.DEFAULT);
            }
          })
        );
      }
    }
    this.createBoardLabels();
    this.environment = buildEnvironment(this.scene, this.theme);
  }

  private squareColor(x: number, z: number): BABYLON.Color3 {
    // a1 (0,0) is dark: (x + z) even is the dark square.
    const [r, g, b] = (x + z) % 2 === 0 ? this.theme.darkSquare : this.theme.lightSquare;
    return new BABYLON.Color3(r, g, b);
  }

  /** Recolor squares and labels and rebuild platform, enclosure and trays. Pieces are untouched. */
  public applyTheme(theme: SceneTheme): void {
    this.theme = theme;
    this.squares.forEach((square, key) => {
      const [x, z] = key.split(',').map(Number);
      const mat = square.getMesh().material as BABYLON.StandardMaterial | null;
      if (mat) {
        mat.diffuseColor = this.squareColor(x, z);
      }
    });
    this.labelTiles.forEach((tile) => this.paintLabel(tile));
    disposeEnvironment(this.environment);
    this.environment = buildEnvironment(this.scene, theme);
  }

  private paintLabel(tile: LabelTile): void {
    const ctx = tile.texture.getContext() as CanvasRenderingContext2D;
    const [r, g, b] = this.theme.labelTile;
    ctx.fillStyle = `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)})`;
    ctx.fillRect(0, 0, 256, 256);
    ctx.font = 'bold 128px Arial';
    ctx.fillStyle = this.theme.labelGlyph;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tile.text, 128, 128);
    tile.texture.update();
    tile.material.diffuseColor = new BABYLON.Color3(1, 1, 1);
  }

  private createBoardLabels(): void {
    const createLabelTile = (text: string, x: number, z: number, isFile: boolean) => {
      const tile = BABYLON.MeshBuilder.CreateBox(
        `label_${x}_${z}`,
        { width: SQUARE_SIZE, height: 0.1, depth: SQUARE_SIZE },
        this.scene
      );
      tile.position.x = x - BOARD_OFFSET + SQUARE_SIZE / 2;
      tile.position.z = z - BOARD_OFFSET + SQUARE_SIZE / 2;
      tile.position.y = 0;

      const material = new BABYLON.StandardMaterial(`label_material_${x}_${z}`, this.scene);
      tile.material = material;
      tile.isPickable = false;

      const texture = new BABYLON.DynamicTexture(
        `label_texture_${x}_${z}`,
        { width: 256, height: 256 },
        this.scene
      );
      material.diffuseTexture = texture;
      const labelTile = { text, material, texture };
      this.labelTiles.push(labelTile);
      this.paintLabel(labelTile);

      if (!isFile) {
        tile.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        if (z < 0) {
          tile.rotation.y = Math.PI / 2;
        } else {
          tile.rotation.y = -Math.PI / 2;
        }
      }
    };

    const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    files.forEach((file, index) => {
      createLabelTile(file, index, -1, true);
      createLabelTile(file, index, 8, true);
    });

    for (let rank = 0; rank < 8; rank++) {
      createLabelTile((rank + 1).toString(), -1, rank, false);
      createLabelTile((rank + 1).toString(), 8, rank, false);
    }
  }

  public getSquare(position: Position): Square | undefined {
    const key = this.getSquareKey(position);
    const square = this.squares.get(key);
    return square;
  }

  public getSquareKey(position: Position): string {
    return `${position.x},${position.y}`;
  }

  public getSquares(): Map<string, Square> {
    return this.squares;
  }

  public getSquarePosition(mesh: AbstractMesh): Position {
    let match;
    // First try to get position from piece's metadata
    if (this.isPiece(mesh) && mesh.metadata && mesh.metadata.piece) {
      // If the mesh has a piece reference in its metadata, use that
      const piece = mesh.metadata.piece as Piece;
      return piece.getPosition();
    }
    // Fallback to extracting from mesh name
    else if (this.isPiece(mesh)) {
      match = mesh.name.match(/^(?:pawn|rook|knight|bishop|queen|king)_(\d+)_(\d+)/);
      if (match) {
        const [, x, y] = match;
        console.log(`Found position from piece name: x=${x}, y=${y}`);
        return { x: Number(x), y: Number(y) };
      }
    } else if (mesh.name.startsWith('square_')) {
      match = mesh.name.match(/^square_(\d+)_(\d+)/);
      if (match) {
        const [, x, y] = match;
        return { x: Number(x), y: Number(y) };
      }
    }
    const parts = mesh.name.split('_').map(Number);
    return { x: parts[1] || 0, y: parts[2] || 0 };
  }

  public getPieceColor(piece: AbstractMesh): 'white' | 'black' {
    if (piece.metadata?.piece && typeof piece.metadata.piece.getColor === 'function') {
      return piece.metadata.piece.getColor();
    }
    if (typeof piece.metadata?.isWhite === 'boolean') {
      return piece.metadata.isWhite ? 'white' : 'black';
    }
    const pos = this.getSquarePosition(piece);
    const pieceData = this.squares.get(this.getSquareKey(pos));
    return pieceData?.getPiece()?.getColor() || 'white';
  }

  public isPiece(mesh: AbstractMesh): boolean {
    if (mesh.metadata?.type === 'piece' || mesh.metadata?.piece) {
      return true;
    }
    return mesh.name.match(/^(pawn|rook|knight|bishop|queen|king)_/) !== null;
  }

  public printPieceNames(): void {
    console.log('=== PIECE NAMES AND POSITIONS ===');
    const pieceMeshes = this.scene.meshes.filter((mesh) => this.isPiece(mesh));
    pieceMeshes.forEach((mesh) => {
      const pieceMatch = mesh.name.match(/^(pawn|rook|knight|bishop|queen|king)_(\d+)_(\d+)/);
      if (pieceMatch) {
        const [_, _type, initialX, initialY] = pieceMatch;
        const initialPos = `${initialX},${initialY}`;
        const currentPos = `${Math.round(mesh.position.x)},${Math.round(mesh.position.z)}`;
        const color = this.getPieceColor(mesh);

        console.log(`${mesh.name}: initial(${initialPos}) current(${currentPos}) color(${color})`);
      }
    });
    console.log('================================');
  }

  public printBoardState(): void {
    console.log('=== CURRENT BOARD STATE ===');
    const boardRepresentation = Array(8)
      .fill(null)
      .map(() => Array(8).fill('...'));
    this.squares.forEach((square) => {
      const piece = square.getPiece();
      if (piece) {
        const pos = square.getPosition();
        const x = pos.x;
        const y = pos.y;
        if (x >= 0 && x < 8 && y >= 0 && y < 8) {
          const pieceSymbol =
            piece.getColor() === 'white'
              ? piece.getType().toUpperCase()
              : piece.getType().toLowerCase();
          boardRepresentation[y][x] = pieceSymbol.padEnd(3, ' ');
        }
      }
    });
    console.log('0 1 2 3 4 5 6 7');
    boardRepresentation.forEach((row, index) => {
      console.log(`${index} ${row.join(' ')}`);
    });
    console.log('========================');
  }

  public isSquare(mesh: AbstractMesh): boolean {
    return (
      mesh.name.match(/^(pawn|rook|knight|bishop|queen|king)_/) === null &&
      mesh.name.startsWith('square_') &&
      !mesh.name.startsWith('extended_square_')
    );
  }

  public movePiece(fromPos: Position, toPos: Position): boolean {
    const fromSquare = this.getSquare(fromPos);
    const toSquare = this.getSquare(toPos);
    if (!fromSquare || !toSquare) return false;

    const piece = fromSquare.getPiece();
    if (!piece) return false;

    const capturedPiece = toSquare.getPiece();
    if (capturedPiece && capturedPiece !== piece) {
      this.removePiece(capturedPiece);
    }

    this.reassignPiece(piece, fromPos, toPos);
    const mesh = piece.getMesh();
    if (mesh) {
      mesh.position.x = toSquare.getMesh().position.x;
      mesh.position.z = toSquare.getMesh().position.z;
    }

    this.clearAllHighlights();

    return true;
  }

  public async applyLegalMove(
    from: Position,
    to: Position,
    flags: PlayedMoveFlags
  ): Promise<ChessPieceType | undefined> {
    const fromSquare = this.getSquare(from);
    const toSquare = this.getSquare(to);
    const mover = fromSquare?.getPiece();
    if (!fromSquare || !toSquare || !mover) {
      return flags.capturedType;
    }

    let captured: Piece | null = null;
    if (flags.enPassant && flags.enPassantCapture) {
      captured = this.getSquare(flags.enPassantCapture)?.getPiece() ?? null;
    } else {
      const occupant = toSquare.getPiece();
      if (occupant && occupant !== mover) {
        captured = occupant;
      }
    }

    if (captured) {
      this.unregisterPiece(captured);
    }

    this.reassignPiece(mover, from, to);

    let rook: Piece | null = null;
    if (flags.castle && flags.rookFrom && flags.rookTo) {
      rook = this.getSquare(flags.rookFrom)?.getPiece() ?? null;
      if (rook) {
        this.reassignPiece(rook, flags.rookFrom, flags.rookTo);
      }
    }

    const animations: Promise<void>[] = [];
    const moverMesh = mover.getMesh();
    if (moverMesh) {
      animations.push(animateMeshTo(moverMesh, this.worldPositionOnSquare(moverMesh, to)));
    }
    if (rook && flags.rookTo) {
      const rookMesh = rook.getMesh();
      if (rookMesh) {
        animations.push(
          animateMeshTo(rookMesh, this.worldPositionOnSquare(rookMesh, flags.rookTo))
        );
      }
    }
    if (captured) {
      animations.push(this.captureBeat(mover, captured));
    }

    await Promise.all(animations);

    if (flags.promotion) {
      this.promotePiece(to, flags.promotion);
    }

    return flags.capturedType;
  }

  /**
   * Park `captured` on the capturer's tray. The beat depends on the capturing piece
   * (docs/rendering/animations.md) and the whole sequence stays under ~350 ms.
   */
  private async captureBeat(capturer: Piece, captured: Piece): Promise<void> {
    const mesh = captured.getMesh();
    const owner = capturer.getColor();
    const row: GraveRow = captured.getType() === 'pawn' ? 'pawn' : 'officer';
    const slot = traySlotPosition(owner, row, this.graveyard[owner][row].length);
    this.graveyard[owner][row].push(captured);
    if (!mesh) {
      return;
    }
    this.makeInert(mesh);

    const towardTray = owner === 'white' ? -1 : 1;
    const baseRotation = mesh.rotation.clone();
    const baseScaling = mesh.scaling.clone();
    const capturerType = capturer.getType();
    const tip = capturerType === 'knight' ? 1.1 : 0.45;

    const capturedPath = (async () => {
      await animateRotationTo(
        mesh,
        new BABYLON.Vector3(baseRotation.x + tip * towardTray, baseRotation.y, baseRotation.z),
        6
      );
      await Promise.all([
        animateMeshTo(mesh, slot),
        animateRotationTo(mesh, baseRotation),
        animateScaleTo(mesh, baseScaling.scale(TRAY_PIECE_SCALE)),
      ]);
    })();

    const capturerMesh = capturer.getMesh();
    const capturerPath = (async () => {
      if (
        !capturerMesh ||
        (capturerType !== 'knight' && capturerType !== 'rook' && capturerType !== 'queen')
      ) {
        return;
      }
      await delayFrames(MOVE_ANIMATION_FRAMES);
      if (capturerType === 'knight') {
        const rest = capturerMesh.rotation.clone();
        const rear = capturer.getColor() === 'white' ? -0.35 : 0.35;
        await animateRotationTo(
          capturerMesh,
          new BABYLON.Vector3(rest.x + rear, rest.y, rest.z),
          4
        );
        await animateRotationTo(capturerMesh, rest, 4);
      } else {
        const rest = capturerMesh.position.clone();
        await animateMeshTo(capturerMesh, rest.add(new BABYLON.Vector3(0, 0.35, 0)), 4);
        await animateMeshTo(capturerMesh, rest, 4);
      }
    })();

    await Promise.all([capturedPath, capturerPath]);
  }

  /** Graveyard meshes are scenery: no picking, no hover materials. */
  private makeInert(mesh: AbstractMesh): void {
    mesh.isPickable = false;
    // A captured piece may still wear its hover highlight.
    const defaultMaterial = mesh.metadata?.defaultMaterial as BABYLON.Material | undefined;
    if (defaultMaterial) {
      mesh.material = defaultMaterial;
    }
    mesh.actionManager?.dispose();
    mesh.actionManager = null;
    mesh.getChildMeshes().forEach((child) => (child.isPickable = false));
  }

  private clearGraveyard(): void {
    (['white', 'black'] as ChessColor[]).forEach((owner) => {
      (['pawn', 'officer'] as GraveRow[]).forEach((row) => {
        this.graveyard[owner][row].forEach((piece) => this.disposePieceMesh(piece));
        this.graveyard[owner][row] = [];
      });
    });
  }

  /** Captured piece types per owner tray, in slot order. */
  public graveyardTypes(): Record<ChessColor, ChessPieceType[]> {
    const types = (owner: ChessColor) =>
      [...this.graveyard[owner].pawn, ...this.graveyard[owner].officer].map((piece) =>
        piece.getType()
      );
    return { white: types('white'), black: types('black') };
  }

  /** Place static (no animation) graveyard pieces. `byOwner[c]` are pieces taken by `c`. */
  public setGraveyard(byOwner: Record<ChessColor, ChessPieceType[]>): void {
    this.clearGraveyard();
    (['white', 'black'] as ChessColor[]).forEach((owner) => {
      const victimIsWhite = owner === 'black';
      byOwner[owner].forEach((type) => {
        const row: GraveRow = type === 'pawn' ? 'pawn' : 'officer';
        const index = this.graveyard[owner][row].length;
        if (index >= (row === 'pawn' ? 8 : 7)) {
          return;
        }
        const slot = traySlotPosition(owner, row, index);
        const material = this.materials.get(`${type}_${victimIsWhite ? 'white' : 'black'}`);
        const mesh = createPiece(type, victimIsWhite, 0, 0, this.scene, material, this.pieceSet);
        mesh.name = `grave_${type}_${owner}_${row}_${index}`;
        mesh.position.copyFrom(slot);
        mesh.position.y = TRAY_SURFACE_Y;
        mesh.scaling.scaleInPlace(TRAY_PIECE_SCALE);
        this.makeInert(mesh);
        const piece = new Piece(mesh, { x: -1, y: -1 }, victimIsWhite, type);
        mesh.metadata = { type: 'graveyard', pieceType: type };
        this.graveyard[owner][row].push(piece);
      });
    });
  }

  /** Infer captured material from what is left on the board (FEN loads and server resyncs). */
  public static graveyardFromMaterial(
    pieces: { type: ChessPieceType; color: ChessColor }[]
  ): Record<ChessColor, ChessPieceType[]> {
    const missing = (victim: ChessColor): ChessPieceType[] => {
      const left = (type: ChessPieceType) =>
        pieces.filter((p) => p.color === victim && p.type === type).length;
      // Promoted pieces beyond the starting count were pawns once.
      const promotedExtras = OFFICER_ORDER.reduce(
        (sum, type) => sum + Math.max(0, left(type) - START_COUNTS[type]),
        0
      );
      const result: ChessPieceType[] = [];
      const pawnsGone = Math.max(0, START_COUNTS.pawn - left('pawn') - promotedExtras);
      for (let i = 0; i < pawnsGone; i++) result.push('pawn');
      OFFICER_ORDER.forEach((type) => {
        for (let i = 0; i < Math.max(0, START_COUNTS[type] - left(type)); i++) result.push(type);
      });
      return result;
    };
    return { white: missing('black'), black: missing('white') };
  }

  private worldPositionOnSquare(mesh: AbstractMesh, to: Position): BABYLON.Vector3 {
    const square = this.getSquare(to);
    if (!square) {
      return mesh.position.clone();
    }
    const squareMesh = square.getMesh();
    return new BABYLON.Vector3(squareMesh.position.x, mesh.position.y, squareMesh.position.z);
  }

  private reassignPiece(piece: Piece, from: Position, to: Position): void {
    const fromSquare = this.getSquare(from);
    const toSquare = this.getSquare(to);
    if (fromSquare && fromSquare.getPiece() === piece) {
      fromSquare.setPiece(null);
    }
    if (toSquare) {
      toSquare.setPiece(piece);
    }
    piece.setPosition(to);
    const type = piece.getType();
    const pieceMap = this.piecesByType.get(type);
    if (pieceMap) {
      pieceMap.delete(`${from.x},${from.y}`);
      pieceMap.set(`${to.x},${to.y}`, piece);
    }
    const mesh = piece.getMesh();
    if (mesh && mesh.metadata) {
      mesh.metadata.position = to;
    }
  }

  private unregisterPiece(piece: Piece): void {
    const position = piece.getPosition();
    const square = this.getSquare(position);
    if (square && square.getPiece() === piece) {
      square.setPiece(null);
    }
    const type = piece.getType();
    const pieceMap = this.piecesByType.get(type);
    if (pieceMap) {
      pieceMap.delete(`${position.x},${position.y}`);
    }
  }

  private disposePieceMesh(piece: Piece): void {
    const mesh = piece.getMesh();
    if (mesh) {
      mesh.metadata = null;
      mesh.dispose();
    }
  }

  public promotePiece(position: Position, type: ChessPieceType): void {
    const square = this.getSquare(position);
    const existing = square?.getPiece();
    if (!square || !existing) {
      return;
    }
    const isWhite = existing.isWhitePiece();
    this.removePiece(existing);
    const materialKey = `${type}_${isWhite ? 'white' : 'black'}`;
    const material = this.materials.get(materialKey);
    const mesh = createPiece(
      type,
      isWhite,
      position.x,
      position.y,
      this.scene,
      material,
      this.pieceSet
    );
    const piece = new Piece(mesh, position, isWhite, type);
    square.setPiece(piece);
    if (!this.piecesByType.has(type)) {
      this.piecesByType.set(type, new Map());
    }
    this.piecesByType.get(type)!.set(`${position.x},${position.y}`, piece);
  }

  public replaceAllPieces(
    pieces: { type: ChessPieceType; color: 'white' | 'black'; position: Position }[],
    graveyard: Record<ChessColor, ChessPieceType[]> = Board.graveyardFromMaterial(pieces)
  ): void {
    this.setGraveyard(graveyard);
    const existing: Piece[] = [];
    this.squares.forEach((square) => {
      const piece = square.getPiece();
      if (piece) {
        existing.push(piece);
      }
    });
    existing.forEach((piece) => this.removePiece(piece));
    for (const spec of pieces) {
      const isWhite = spec.color === 'white';
      const materialKey = `${spec.type}_${spec.color}`;
      const material = this.materials.get(materialKey);
      const mesh = createPiece(
        spec.type,
        isWhite,
        spec.position.x,
        spec.position.y,
        this.scene,
        material,
        this.pieceSet
      );
      const piece = new Piece(mesh, spec.position, isWhite, spec.type);
      const square = this.getSquare(spec.position);
      if (square) {
        square.setPiece(piece);
      }
      if (!this.piecesByType.has(spec.type)) {
        this.piecesByType.set(spec.type, new Map());
      }
      this.piecesByType.get(spec.type)!.set(`${spec.position.x},${spec.position.y}`, piece);
    }
  }

  public removePiece(piece: Piece): void {
    this.unregisterPiece(piece);
    this.disposePieceMesh(piece);
  }

  public createInitialPieces(): void {
    console.log('Creating initial pieces');
    this.createPieceMaterials();
    const initialLayout: [ChessPieceType, boolean, number, number][] = [
      // White pieces (back row and pawns)
      ['rook', true, 0, 0],
      ['knight', true, 1, 0],
      ['bishop', true, 2, 0],
      ['queen', true, 3, 0],
      ['king', true, 4, 0],
      ['bishop', true, 5, 0],
      ['knight', true, 6, 0],
      ['rook', true, 7, 0],
      ...Array(8)
        .fill(0)
        .map((_, i) => ['pawn', true, i, 1] as [ChessPieceType, boolean, number, number]),
      // Black pieces (back row and pawns)
      ['rook', false, 0, 7],
      ['knight', false, 1, 7],
      ['bishop', false, 2, 7],
      ['queen', false, 3, 7],
      ['king', false, 4, 7],
      ['bishop', false, 5, 7],
      ['knight', false, 6, 7],
      ['rook', false, 7, 7],
      ...Array(8)
        .fill(0)
        .map((_, i) => ['pawn', false, i, 6] as [ChessPieceType, boolean, number, number]),
    ];

    // Create all pieces and place them on their squares
    for (const [type, isWhite, x, y] of initialLayout) {
      const colorStr = isWhite ? 'white' : 'black';
      const materialKey = `${type}_${colorStr}`;
      const material = this.materials.get(materialKey);
      const mesh = createPiece(type, isWhite, x, y, this.scene, material, this.pieceSet);
      const position = { x, y };
      const square = this.getSquare(position);

      if (square) {
        const piece = new Piece(mesh, position, isWhite, type); // Create the piece object and place it on the square
        square.setPiece(piece);
        if (!this.piecesByType.has(type)) {
          // Store the piece for easy lookup
          this.piecesByType.set(type, new Map());
        }
        const pieceMap = this.piecesByType.get(type)!;
        pieceMap.set(`${x},${y}`, piece);
      } else {
        console.warn(`Square not found for position ${x},${y}`);
      }
    }
  }

  private createPieceMaterials(): void {
    const pieceTypes: ChessPieceType[] = ['pawn', 'rook', 'knight', 'bishop', 'queen', 'king'];
    const white = createSetMaterial(this.scene, this.pieceSet, 'white');
    const black = createSetMaterial(this.scene, this.pieceSet, 'black');
    for (const type of pieceTypes) {
      this.materials.set(`${type}_white`, white);
      this.materials.set(`${type}_black`, black);
    }
  }

  /**
   * Switch silhouettes and materials. Board pieces and the graveyard are rebuilt from the
   * current position; the move list is not replayed.
   */
  public setPieceSet(
    pieceSet: PieceSetId,
    pieces: { type: ChessPieceType; color: ChessColor; position: Position }[]
  ): void {
    const graveyard = this.graveyardTypes();
    const oldMaterials = new Set(this.materials.values());
    this.pieceSet = pieceSet;
    this.materials.clear();
    this.createPieceMaterials();
    this.replaceAllPieces(pieces, graveyard);
    oldMaterials.forEach((mat) => mat.dispose(false, true));
  }

  public saveGameState(currentTurn: 'white' | 'black', moveHistory: any[] = []): void {
    const pieces: {
      position: Position;
      type: ChessPieceType;
      isWhite: boolean;
      meshPosition: BABYLON.Vector3;
    }[] = [];

    // Collect all pieces and their current positions
    this.squares.forEach((square) => {
      const piece = square.getPiece();
      if (piece) {
        const mesh = piece.getMesh();
        pieces.push({
          position: piece.getPosition(),
          type: piece.getType(),
          isWhite: piece.isWhitePiece(),
          meshPosition: new BABYLON.Vector3(mesh.position.x, mesh.position.y, mesh.position.z),
        });
      }
    });

    // Save the current state
    this.savedState = {
      pieces,
      currentTurn,
      moveHistory: [...moveHistory],
    };

    console.log('Game state saved:', this.savedState);
  }

  public restoreGameState(): 'white' | 'black' | null {
    if (!this.savedState) {
      console.warn('No saved game state to restore');
      return null;
    }
    this.squares.forEach((square) => {
      if (square.getPiece()) {
        square.setPiece(null);
      }
    });

    for (const pieceData of this.savedState.pieces) {
      const { position, type, isWhite, meshPosition } = pieceData;
      const square = this.getSquare(position);
      if (square) {
        const meshName = `${type}_${position.x}_${position.y}`;
        let mesh = this.scene.getMeshByName(meshName) as BABYLON.Mesh;

        if (!mesh) {
          mesh = createPiece(type, isWhite, position.x, position.y, this.scene);
        }
        mesh.position.x = meshPosition.x;
        mesh.position.y = meshPosition.y;
        mesh.position.z = meshPosition.z;
        const piece = new Piece(mesh, position, isWhite, type);
        square.setPiece(piece);
      }
    }

    return this.savedState.currentTurn;
  }

  public hasSavedState(): boolean {
    return this.savedState !== null;
  }

  public clearHighlights(): void {
    this.highlightedSquares.forEach((square) => {
      square.setHighlightState(SquareHighlightState.DEFAULT);
    });
    this.highlightedSquares = [];
  }

  public highlightValidMoves(dests: Position[], selected: Position): void {
    this.clearHighlights();
    const pieceSquare = this.getSquare(selected);
    if (pieceSquare) {
      pieceSquare.setHighlightState(SquareHighlightState.SELECTED);
      this.highlightedSquares.push(pieceSquare);
    }

    dests.forEach((position) => {
      const square = this.getSquare(position);
      if (!square) {
        return;
      }
      if (square.getPiece()) {
        square.setHighlightState(SquareHighlightState.ENDANGERED);
      } else {
        square.setHighlightState(SquareHighlightState.VALID_MOVE);
      }
      this.highlightedSquares.push(square);
    });
  }

  public highlightLastMove(from: Position, to: Position): void {
    const fromSquare = this.getSquare(from);
    const toSquare = this.getSquare(to);
    if (fromSquare) {
      fromSquare.setHighlightState(SquareHighlightState.LAST_MOVE);
      this.highlightedSquares.push(fromSquare);
    }
    if (toSquare) {
      toSquare.setHighlightState(SquareHighlightState.LAST_MOVE);
      this.highlightedSquares.push(toSquare);
    }
  }

  public isValidMoveSquare(position: Position): boolean {
    const square = this.getSquare(position);
    return square ? square.getHighlightState() === SquareHighlightState.VALID_MOVE : false;
  }

  public highlightKingInCheck(color: 'white' | 'black'): void {
    let kingSquare: Square | undefined;
    for (const [_, square] of this.squares) {
      const piece = square.getPiece();
      if (piece && piece.getType() === 'king' && piece.getColor() === color) {
        kingSquare = square;
        break;
      }
    }

    if (kingSquare) {
      kingSquare.highlightAsCheck();
      this.highlightedSquares.push(kingSquare);
      console.log(`Highlighted ${color} king as in check`);
    }
  }

  public highlightEndangeredPiece(position: Position): void {
    const square = this.getSquare(position);

    if (square && square.getPiece()) {
      square.highlightAsEndangered();
      this.highlightedSquares.push(square);
      console.log(`Highlighted piece at ${position.x},${position.y} as endangered`);
    }
  }

  public findEndangeredPieces(_currentTurn: 'white' | 'black'): Position[] {
    return [];
  }

  public isPieceEndangered(_position: Position, _currentTurn: 'white' | 'black'): boolean {
    return false;
  }

  public getSquarePositionFromPieceMesh(mesh: AbstractMesh): Position | null {
    if (!this.isPiece(mesh)) {
      return null;
    }

    return this.getSquarePosition(mesh);
  }

  public getPieceColorFromMesh(mesh: AbstractMesh): 'white' | 'black' | null {
    if (!this.isPiece(mesh)) {
      return null;
    }

    return this.getPieceColor(mesh);
  }

  public highlightValidMovesFromPosition(position: Position, dests: Position[]): void {
    this.highlightValidMoves(dests, position);
  }

  public clearAllHighlights(): void {
    this.clearHighlights();
  }
}

export const createChessBoard = (scene: BABYLON.Scene): Board => {
  const squares = new Map<string, Square>();
  console.log(squares.size);
  console.log('Creating chess board with initial squares map:', squares);
  const board = new Board(scene, squares);
  const ground = BABYLON.MeshBuilder.CreateGround(
    'ground',
    { width: BOARD_SIZE + 4, height: BOARD_SIZE + 4 },
    scene
  );
  const groundMaterial = new BABYLON.StandardMaterial('groundMat', scene);
  groundMaterial.diffuseColor = new BABYLON.Color3(0.3, 0.3, 0.3);
  ground.material = groundMaterial;
  ground.position.y = -0.1;

  for (let x = 0; x < BOARD_SIZE; x++) {
    for (let z = 0; z < BOARD_SIZE; z++) {
      const name = `square_${x}_${z}`;
      const square = BABYLON.MeshBuilder.CreateBox(
        name,
        { width: SQUARE_SIZE, height: 0.3, depth: SQUARE_SIZE },
        scene
      );
      const squareObj = new Square(square, name);
      const key = `${x},${z}`;
      squares.set(key, squareObj);
      square.position.x = x - BOARD_OFFSET + SQUARE_SIZE / 2;
      square.position.y = 0.15; // Center the square vertically
      square.position.z = z - BOARD_OFFSET + SQUARE_SIZE / 2;
      const defaultMaterial = new BABYLON.StandardMaterial(`square_material_${x}_${z}`, scene);
      defaultMaterial.diffuseColor = (x + z) % 2 === 0 ? COLORS.LIGHT_SQUARE : COLORS.DARK_SQUARE;
      const highlightMaterial = new BABYLON.StandardMaterial(`square_highlight_${x}_${z}`, scene);
      highlightMaterial.diffuseColor =
        (x + z) % 2 === 0 ? COLORS.LIGHT_SQUARE.scale(1.3) : COLORS.DARK_SQUARE.scale(1.3);
      highlightMaterial.emissiveColor = new BABYLON.Color3(0.2, 0.2, 0.1);
      square.material = defaultMaterial;
      square.actionManager = new BABYLON.ActionManager(scene);
      square.actionManager.registerAction(
        new BABYLON.ExecuteCodeAction(BABYLON.ActionManager.OnPointerOverTrigger, () => {
          const squareObj = squares.get(`${x},${z}`);
          if (squareObj && squareObj.getHighlightState() === SquareHighlightState.DEFAULT) {
            squareObj.setHighlightState(SquareHighlightState.HOVER);
          }
        })
      );
      square.actionManager.registerAction(
        new BABYLON.ExecuteCodeAction(BABYLON.ActionManager.OnPointerOutTrigger, () => {
          const squareObj = squares.get(`${x},${z}`);
          if (squareObj && squareObj.getHighlightState() === SquareHighlightState.HOVER) {
            squareObj.setHighlightState(SquareHighlightState.DEFAULT);
          }
        })
      );
    }
  }

  const createLabelTile = (text: string, x: number, z: number, isFile: boolean) => {
    const tile = BABYLON.MeshBuilder.CreateBox(
      `label_${x}_${z}`,
      { width: SQUARE_SIZE, height: 0.1, depth: SQUARE_SIZE },
      scene
    );
    tile.position.x = x - BOARD_OFFSET + SQUARE_SIZE / 2;
    tile.position.z = z - BOARD_OFFSET + SQUARE_SIZE / 2;
    tile.position.y = 0;
    const material = new BABYLON.StandardMaterial(`label_material_${x}_${z}`, scene);
    // material.diffuseColor = new BABYLON.Color3(0.4, 0.4, 0.4); // Gray color
    material.diffuseColor = new BABYLON.Color3(183 / 255, 65 / 255, 14 / 255); // Gray color
    tile.material = material;
    const texture = new BABYLON.DynamicTexture( // Create dynamic texture for text
      `label_texture_${x}_${z}`,
      { width: 256, height: 256 },
      scene
    );

    const textContext = texture.getContext() as CanvasRenderingContext2D;
    textContext.font = 'bold 128px Arial';
    textContext.fillStyle = 'white';
    textContext.textAlign = 'center';
    textContext.textBaseline = 'middle';
    textContext.fillText(text, 128, 128);
    texture.update();

    material.diffuseTexture = texture; // Apply texture
    if (!isFile) {
      tile.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      if (z < 0) {
        tile.rotation.y = Math.PI / 2;
      } else {
        tile.rotation.y = -Math.PI / 2;
      }
    }
  };

  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  files.forEach((file, index) => {
    createLabelTile(file, index, -1, true);
    createLabelTile(file, index, 8, true);
  });

  for (let rank = 0; rank < 8; rank++) {
    createLabelTile((rank + 1).toString(), -1, rank, false);
    createLabelTile((rank + 1).toString(), 8, rank, false);
  }

  return board;
};

// export const createExtendedGrid = (scene: BABYLON.Scene): void => {
//     const ground = BABYLON.MeshBuilder.CreateGround(
//         'ground', { width: 1000, height: 1000 }, scene
//     );
//     const groundMaterial = new BABYLON.StandardMaterial('groundMat', scene);
//     groundMaterial.diffuseColor = new BABYLON.Color3(0.3, 0.3, 0.3);
//     ground.material = groundMaterial;
//     ground.position.y = -0.1;

//     const boardStart = -1;
//     const boardEnd = 8;
//     const extendedSize = 5;

//     for (let x = boardStart - extendedSize; x < boardEnd + extendedSize; x++) {
//         for (let z = boardStart - extendedSize; z < boardEnd + extendedSize; z++) {

//             const isCornerTile = (x === -1 || x === 8) && (z === -1 || z === 8);
//             const isInBoardArea = x >= boardStart && x <= boardEnd && z >= boardStart && z <= boardEnd;
//             if (isInBoardArea && !isCornerTile) {
//                 continue;
//             }

//             const square = BABYLON.MeshBuilder.CreateBox(
//                 `extended_square_${x}_${z}`,
//                 { width: SQUARE_SIZE, height: 0.1, depth: SQUARE_SIZE },
//                 scene
//             );
//             square.position.x = x - BOARD_OFFSET + SQUARE_SIZE / 2;
//             square.position.z = z - BOARD_OFFSET + SQUARE_SIZE / 2;

//             const material = new BABYLON.StandardMaterial(`extended_square_material_${x}_${z}`, scene);
//             material.diffuseColor = (x + z) % 2 === 0 ? COLORS.EXTENDED_LIGHT : COLORS.EXTENDED_DARK;
//             square.material = material;
//         }
//     }
// };

export const createInitialPieces = (scene: BABYLON.Scene): void => {
  const tempBoard = new Board(scene); // We create a temporary board just to use its createInitialPieces method
  tempBoard.createInitialPieces();
};

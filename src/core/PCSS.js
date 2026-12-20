import * as THREE from 'three';

let pcssPatched = false;

/**
 * Contact-hardening PCSS (Percentage-Closer Soft Shadows) for High mode ONLY.
 *
 * Isolation guarantee:
 * - Patches ONLY the `#if defined( SHADOWMAP_TYPE_PCF )` branch in Three.js's
 *   `shadowmap_pars_fragment` shader chunk.
 * - Standard mode uses `THREE.PCFSoftShadowMap` (`SHADOWMAP_TYPE_PCF_SOFT`), so
 *   Standard executes 100% unmodified stock Three.js shadow code.
 * - Lite mode has `shadows: false`.
 */
export function installHighModePCSS() {
  if (pcssPatched) return;

  const pcssBlock = /* glsl */ `
		#if defined( SHADOWMAP_TYPE_PCF )
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;

			// 16-tap Vogel/Poisson disk rotated per-pixel with interleaved gradient noise
			float ign = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
			float angle = ign * 6.28318530718;
			float s = sin( angle );
			float c = cos( angle );
			mat2 rot = mat2( c, -s, s, c );

			vec2 poisson[16];
			poisson[0]  = vec2( -0.94201624, -0.39906216 );
			poisson[1]  = vec2(  0.94558609, -0.76890725 );
			poisson[2]  = vec2( -0.09418410, -0.92938870 );
			poisson[3]  = vec2(  0.34495938,  0.29387760 );
			poisson[4]  = vec2( -0.91588581,  0.45771432 );
			poisson[5]  = vec2( -0.81544232, -0.87912464 );
			poisson[6]  = vec2( -0.38277543,  0.27676845 );
			poisson[7]  = vec2(  0.97484398,  0.75648379 );
			poisson[8]  = vec2(  0.44323325, -0.97511554 );
			poisson[9]  = vec2(  0.53742981, -0.47373420 );
			poisson[10] = vec2( -0.26496911, -0.41893023 );
			poisson[11] = vec2(  0.79197514,  0.19090188 );
			poisson[12] = vec2( -0.24188840,  0.99706507 );
			poisson[13] = vec2( -0.81409955,  0.91437590 );
			poisson[14] = vec2(  0.19984126,  0.78641367 );
			poisson[15] = vec2(  0.14383161, -0.14100790 );

			// Step 1: Blocker search (find average occluder depth)
			float searchRadius = max( shadowRadius * 2.2, 3.0 );
			float blockerSum = 0.0;
			float numBlockers = 0.0;
			float blockerBias = 0.0006;
			for ( int i = 0; i < 12; i++ ) {
				vec2 offset = ( rot * poisson[i] ) * texelSize * searchRadius;
				float sampleDepth = unpackRGBAToDepth( texture2D( shadowMap, shadowCoord.xy + offset ) );
				if ( sampleDepth < shadowCoord.z - blockerBias ) {
					blockerSum += sampleDepth;
					numBlockers += 1.0;
				}
			}

			if ( numBlockers < 0.5 ) {
				shadow = 1.0;
			} else {
				float avgBlockerDepth = blockerSum / numBlockers;
				// Orthographic sun depth is linear: near-zero gap -> crisp contact shadow, larger gap -> soft penumbra
				float receiverBlockerGap = max( 0.0, shadowCoord.z - avgBlockerDepth );
				float penumbraTexels = clamp( 0.85 + receiverBlockerGap * 115.0 * max( shadowRadius, 1.0 ), 0.85, 9.5 );

				float sum = 0.0;
				for ( int i = 0; i < 16; i++ ) {
					vec2 offset = ( rot * poisson[i] ) * texelSize * penumbraTexels;
					sum += texture2DCompare( shadowMap, shadowCoord.xy + offset, shadowCoord.z );
				}
				shadow = sum * ( 1.0 / 16.0 );
			}
  `;

  const src = THREE.ShaderChunk.shadowmap_pars_fragment;
  const startMarker = '#if defined( SHADOWMAP_TYPE_PCF )';
  const endMarker = '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )';

  const startIdx = src.indexOf(startMarker);
  const endIdx = src.indexOf(endMarker);

  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    THREE.ShaderChunk.shadowmap_pars_fragment =
      src.slice(0, startIdx) + pcssBlock + '\n\t\t' + src.slice(endIdx);
    pcssPatched = true;
  } else {
    console.warn('[SimVerse High] Could not locate SHADOWMAP_TYPE_PCF block for PCSS patch; falling back to default PCF.');
  }
}
